import fs from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { env } from "../../src/config/env.js";
import { dbKeyFor, ensureEncrypted, openSqlite, PLAIN_BACKUP_SUFFIX } from "../../src/db/sqliteFile.js";

// Une base créée avant le chiffrement (installation existante) est chiffrée sur place
// au démarrage ; une copie en clair est gardée à côté pour pouvoir revenir en arrière.
describe("ensureEncrypted : base encore en clair", () => {
  const file = () => path.join(env.DATABASE_DIR, `ancienne-${Date.now()}.db`);

  const createPlainDb = async (dbFile: string) => {
    const plain = createClient({ url: `file:${dbFile.replace(/\\/g, "/")}` });
    await plain.execute("CREATE TABLE note (valeur TEXT)");
    await plain.execute("INSERT INTO note VALUES ('18/20')");
    plain.close();
  };

  it("chiffre la base, garde une copie en clair et conserve les données", async () => {
    const dbFile = file();
    await createPlainDb(dbFile);

    const { client, outcome } = await ensureEncrypted(dbFile, "ancien-profil");
    client.close();
    expect(outcome).toBe("encrypted");

    // La copie en clair existe et se lit sans clé
    const backup = createClient({ url: `file:${(dbFile + PLAIN_BACKUP_SUFFIX).replace(/\\/g, "/")}` });
    expect((await backup.execute("SELECT valeur FROM note")).rows[0]?.valeur).toBe("18/20");
    backup.close();

    // La base, elle, ne se lit plus qu'avec sa clé
    const withoutKey = createClient({ url: `file:${dbFile.replace(/\\/g, "/")}` });
    await expect(withoutKey.execute("SELECT valeur FROM note")).rejects.toThrow();
    withoutKey.close();

    const withKey = openSqlite(dbFile, dbKeyFor("ancien-profil"));
    expect((await withKey.execute("SELECT valeur FROM note")).rows[0]?.valeur).toBe("18/20");
    withKey.close();
  });

  it("n'écrase pas une copie en clair déjà présente", async () => {
    const dbFile = file();
    await createPlainDb(dbFile);
    fs.writeFileSync(dbFile + PLAIN_BACKUP_SUFFIX, "copie plus ancienne");

    const { client } = await ensureEncrypted(dbFile, "autre-profil");
    client.close();

    expect(fs.readFileSync(dbFile + PLAIN_BACKUP_SUFFIX, "utf8")).toBe("copie plus ancienne");
  });

  it("une base déjà chiffrée n'est ni recopiée ni modifiée", async () => {
    const dbFile = file();
    await createPlainDb(dbFile);
    (await ensureEncrypted(dbFile, "profil-ok")).client.close();
    fs.rmSync(dbFile + PLAIN_BACKUP_SUFFIX);

    const { client, outcome } = await ensureEncrypted(dbFile, "profil-ok");
    client.close();
    expect(outcome).toBe("ok");
    expect(fs.existsSync(dbFile + PLAIN_BACKUP_SUFFIX)).toBe(false);
  });
});

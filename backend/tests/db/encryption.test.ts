import fs from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { dbKeyFor, ensureEncrypted, openSqlite, toLibsqlUrl } from "../../src/db/sqliteFile.js";
import { masterDbPath } from "../../src/config/db.js";
import { createTestProfile, dbOf, isPlainSqlite, testPath } from "../helpers/db.js";

/** Ouvre sans clé ou avec une autre clé : doit échouer sur une base chiffrée */
const readsWith = async (file: string, key?: string | null): Promise<boolean> => {
  const client = openSqlite(file, key);
  try {
    await client.execute("SELECT count(*) FROM sqlite_master");
    return true;
  } catch {
    return false;
  } finally {
    client.close();
  }
};

describe("D1 : bases SQLite chiffrées", () => {
  it("master.db et la base d'un profil ne sont pas lisibles sans la clé", async () => {
    const p = await createTestProfile({ email: "chiffre@example.com" });
    const userFile = path.resolve(p.dbPath);

    for (const file of [masterDbPath(), userFile]) {
      expect(isPlainSqlite(file)).toBe(false);
      expect(await readsWith(file, null)).toBe(false);
    }
    // Les données passent bien par Prisma (clé correcte)
    expect(await dbOf(p).localUser.count()).toBe(1);
    // L'email n'apparaît nulle part en clair dans le fichier
    expect(fs.readFileSync(userFile).includes(Buffer.from(p.email))).toBe(false);
  });

  it("chaque profil a sa propre clé", async () => {
    const a = await createTestProfile();
    await createTestProfile();
    const keyOfOther = dbKeyFor("quelqu-un-d-autre@example.com");
    expect(await readsWith(path.resolve(a.dbPath), keyOfOther)).toBe(false);
  });

  it("une base en clair (installation antérieure) est chiffrée sur place, données gardées", async () => {
    const file = testPath("ancienne.db");
    const plain = createClient({ url: toLibsqlUrl(file) });
    await plain.execute("CREATE TABLE note (valeur TEXT)");
    await plain.execute("INSERT INTO note VALUES ('17,5 / 20')");
    plain.close();
    expect(isPlainSqlite(file)).toBe(true);

    const { client, outcome } = await ensureEncrypted(file, "ancienne@example.com");
    const rows = (await client.execute("SELECT valeur FROM note")).rows;
    client.close();

    expect(outcome).toBe("encrypted");
    expect(rows[0]?.valeur).toBe("17,5 / 20");
    expect(isPlainSqlite(file)).toBe(false);
    expect(fs.readFileSync(file).includes(Buffer.from("17,5 / 20"))).toBe(false);
  });

  it("rotation : une base chiffrée avec une ancienne clé est rechiffrée avec la clé active", async () => {
    const file = testPath("rotation.db");
    const oldKey = dbKeyFor("rotation@example.com", "v2") as string;
    const old = openSqlite(file, oldKey);
    await old.execute("CREATE TABLE t (x TEXT)");
    await old.execute("INSERT INTO t VALUES ('ok')");
    old.close();

    const first = await ensureEncrypted(file, "rotation@example.com");
    first.client.close();
    expect(first.outcome).toBe("rekeyed");
    expect(await readsWith(file, dbKeyFor("rotation@example.com"))).toBe(true);

    const second = await ensureEncrypted(file, "rotation@example.com");
    second.client.close();
    expect(second.outcome).toBe("ok");
  });

  it("refuse une base qu'aucune clé ne peut ouvrir (sans la modifier)", async () => {
    const file = testPath("illisible.db");
    fs.writeFileSync(file, Buffer.alloc(8192, 7));
    const before = fs.readFileSync(file);
    await expect(ensureEncrypted(file, "illisible@example.com")).rejects.toThrow(/cannot be decrypted/);
    expect(fs.readFileSync(file).equals(before)).toBe(true);
  });

  it("les bases sont en mode WAL", async () => {
    const p = await createTestProfile();
    const client = openSqlite(path.resolve(p.dbPath), dbKeyFor(p.email));
    const mode = (await client.execute("PRAGMA journal_mode")).rows[0]?.journal_mode;
    client.close();
    expect(mode).toBe("wal");
  });
});

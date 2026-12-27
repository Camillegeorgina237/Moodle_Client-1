import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "../../prisma/user/generated/index.js";
import { env } from "../../src/config/env.js";
import type { UserDb } from "../../src/config/db.js";
import { rebaseMoodleFileUrl, rebaseStoredFileUrls } from "../../src/utils/moodleUrl.js";

const OLD = "http://localhost/moodle";
const NEW = "http://192.168.1.10";
const file = "/webservice/pluginfile.php/42/mod_resource/content/1/cours.pdf?forcedownload=1";

const MIGRATIONS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../prisma/user/migrations");

describe("changement d'adresse de Moodle", () => {
  let db: UserDb;

  // Base du dossier temporaire de tests/setup.ts, ouverte sans passer par config/db.ts :
  // ce test ne dépend pas de la façon dont l'application ouvre ou chiffre ses bases.
  beforeAll(async () => {
    const url = `file:${path.join(env.DATABASE_DIR, "adresses.db").replace(/\\/g, "/")}`;
    const client = createClient({ url });
    const steps = fs.readdirSync(MIGRATIONS, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
    for (const step of steps) {
      await client.executeMultiple(fs.readFileSync(path.join(MIGRATIONS, step, "migration.sql"), "utf8"));
    }
    client.close();
    db = new PrismaClient({ adapter: new PrismaLibSql({ url }) });
  });
  afterAll(() => db.$disconnect());

  it("remplace l'adresse et garde le chemin du fichier", () => {
    expect(rebaseMoodleFileUrl(OLD + file, `${NEW}/`)).toBe(NEW + file);
    expect(rebaseMoodleFileUrl(NEW + file, OLD)).toBe(OLD + file);
    expect(rebaseMoodleFileUrl("https://example.com/a.pdf", NEW)).toBe("https://example.com/a.pdf");
  });

  it("met à jour les fichiers enregistrés sans créer de doublon", async () => {
    await db.localFile.create({ data: { filename: "cours.pdf", moodleUrl: OLD + file, localPath: "file_1.pdf" } });
    await db.localFile.create({ data: { filename: "a.pdf", moodleUrl: OLD + "/webservice/pluginfile.php/1/a.pdf" } });
    await db.localFile.create({ data: { filename: "a.pdf", moodleUrl: NEW + "/webservice/pluginfile.php/1/a.pdf" } });
    await db.localFile.create({ data: { filename: "local.pdf" } });

    expect(await rebaseStoredFileUrls(db, NEW)).toBe(1);
    expect(await rebaseStoredFileUrls(db, NEW)).toBe(0);
    const moved = await db.localFile.findUnique({ where: { moodleUrl: NEW + file } });
    expect(moved?.localPath).toBe("file_1.pdf");
    expect(await db.localFile.count()).toBe(4);
  });
});

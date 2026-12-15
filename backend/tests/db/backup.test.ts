import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runBackup } from "../../src/db/backup.js";
import { dbKeyFor, openSqlite } from "../../src/db/sqliteFile.js";
import { getUserMediaDir } from "../../src/utils/storage.js";
import { readMediaFile, writeMediaFile } from "../../src/utils/mediaCrypto.js";
import { createTestProfile, dbOf, isPlainSqlite, testPath } from "../helpers/db.js";

describe("D10 : sauvegarde (npm run db:backup)", () => {
  it("copie cohérente, chiffrée et vérifiée des bases et des médias", async () => {
    const p = await createTestProfile();
    await dbOf(p).course.create({ data: { title: "Cours sauvegardé" } });
    const mediaDir = getUserMediaDir(p.email);
    await writeMediaFile(p.email, path.join(mediaDir, "copie.txt"), Buffer.from("copie"));

    const target = testPath("backups", "test");
    const result = await runBackup(target);
    expect(result.failed).toBe(0);

    const dbCopy = path.join(target, "data", path.basename(p.dbPath));
    expect(fs.existsSync(path.join(target, "data", "master.db"))).toBe(true);
    expect(fs.existsSync(`${dbCopy}-wal`)).toBe(false); // WAL replié dans la copie
    expect(isPlainSqlite(dbCopy)).toBe(false);

    const copy = openSqlite(dbCopy, dbKeyFor(p.email));
    const rows = (await copy.execute("SELECT title FROM Course")).rows;
    copy.close();
    expect(rows.map((r) => r.title)).toContain("Cours sauvegardé");

    const mediaCopy = path.join(target, "data", "media", path.basename(mediaDir), "copie.txt");
    expect((await readMediaFile(p.email, mediaCopy)).toString()).toBe("copie");
    expect(fs.readFileSync(mediaCopy).includes(Buffer.from("copie"))).toBe(false);
  });
});

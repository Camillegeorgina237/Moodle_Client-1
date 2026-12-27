import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { applyMigrations } from "../../src/db/migrator.js";
import { dbKeyFor, openSqlite } from "../../src/db/sqliteFile.js";
import { testPath } from "../helpers/db.js";

const USER_MIGRATIONS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../prisma/user/migrations");

const writeMigration = (dir: string, name: string, sql: string): void => {
  fs.mkdirSync(path.join(dir, name), { recursive: true });
  fs.writeFileSync(path.join(dir, name, "migration.sql"), sql);
};

const tables = async (file: string, key: string): Promise<string[]> => {
  const c = openSqlite(file, key);
  const rows = (await c.execute("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")).rows;
  c.close();
  return rows.map((r) => String(r.name));
};

describe("D7 : migrations appliquées par le serveur, sans le CLI", () => {
  it("applique toutes les migrations user une seule fois, comme prisma migrate deploy", async () => {
    const file = testPath("migr-user.db");
    const key = dbKeyFor("migr@example.com") as string;
    const client = openSqlite(file, key);
    const expected = fs.readdirSync(USER_MIGRATIONS, { withFileTypes: true }).filter((d) => d.isDirectory()).length;

    const first = await applyMigrations(client, USER_MIGRATIONS);
    const second = await applyMigrations(client, USER_MIGRATIONS);
    const rows = (await client.execute('SELECT "migration_name", "checksum", "finished_at" FROM "_prisma_migrations"')).rows;
    client.close();

    expect(first).toHaveLength(expected);
    expect(second).toEqual([]);
    expect(rows).toHaveLength(expected);
    expect(rows.every((r) => r.finished_at !== null && /^[0-9a-f]{64}$/.test(String(r.checksum)))).toBe(true);
    expect(await tables(file, key)).toEqual(expect.arrayContaining(["LocalUser", "Course", "Assignment", "Grade"]));
  });

  it("une migration en échec n'écrit rien et bloque les suivantes", async () => {
    const dir = testPath("migr-echec", "migrations");
    writeMigration(dir, "20260101000000_ok", 'CREATE TABLE "A" ("id" INTEGER PRIMARY KEY);');
    writeMigration(dir, "20260102000000_casse", 'CREATE TABLE "B" ("id" INTEGER PRIMARY KEY);\nCECI N EST PAS DU SQL;');
    writeMigration(dir, "20260103000000_apres", 'CREATE TABLE "C" ("id" INTEGER PRIMARY KEY);');
    const file = testPath("migr-echec", "base.db");
    const key = dbKeyFor("echec@example.com") as string;
    const client = openSqlite(file, key);

    await expect(applyMigrations(client, dir)).rejects.toThrow(/20260102000000_casse/);
    const names = (await client.execute('SELECT "migration_name" FROM "_prisma_migrations"')).rows.map((r) => r.migration_name);
    client.close();

    expect(names).toEqual(["20260101000000_ok"]);
    const t = await tables(file, key);
    expect(t).toContain("A");
    expect(t).not.toContain("B"); // la moitié de la migration cassée est annulée
    expect(t).not.toContain("C");
  });

  it("refuse une migration qui laisse des clés étrangères cassées", async () => {
    const dir = testPath("migr-fk", "migrations");
    writeMigration(
      dir,
      "20260101000000_fk",
      'CREATE TABLE "P" ("id" INTEGER PRIMARY KEY);\n' +
        'CREATE TABLE "E" ("id" INTEGER PRIMARY KEY, "pId" INTEGER REFERENCES "P"("id"));\n' +
        'INSERT INTO "E" VALUES (1, 42);'
    );
    const client = openSqlite(testPath("migr-fk", "base.db"), dbKeyFor("fk@example.com"));
    await expect(applyMigrations(client, dir)).rejects.toThrow(/foreign key/);
    client.close();
  });
});

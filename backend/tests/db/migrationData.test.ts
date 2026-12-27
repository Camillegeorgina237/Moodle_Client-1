import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient, type Client } from "@libsql/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { env } from "../../src/config/env.js";
import { applyMigrations } from "../../src/db/migrator.js";

// La migration db_integrity reconstruit une dizaine de tables (DROP + recréation) sur les
// bases des utilisateurs existants. On la rejoue sur une base remplie au schéma d'avant,
// pour vérifier qu'aucune donnée ne disparaît (copies non envoyées, fichiers, journal…).

const MIGRATIONS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../prisma/user/migrations");
const TARGET = "20261215130000_db_integrity";

const TABLES = [
  "LocalUser", "Course", "Section", "Module", "Assignment", "AssignmentSubmission",
  "FileResource", "LocalFile", "Grade", "CalendarEvent", "CourseParticipant", "SyncCursor", "SyncLog",
];

/** Valeur générique pour une colonne NOT NULL sans valeur par défaut */
const valueFor = (name: string, type: string): unknown => {
  if (name.endsWith("Id")) return 1;
  if (/INT|BOOL/i.test(type)) return 1;
  if (/REAL/i.test(type)) return 1.5;
  if (/DATE/i.test(type)) return "2026-01-01T00:00:00Z";
  return "x";
};

const insert = async (db: Client, table: string, fixed: Record<string, unknown> = {}): Promise<void> => {
  const columns = (await db.execute(`PRAGMA table_info("${table}")`)).rows;
  const names: string[] = [];
  const args: unknown[] = [];
  for (const c of columns) {
    const name = String(c.name);
    if (name === "id") continue;
    if (name in fixed) {
      names.push(name);
      args.push(fixed[name]);
    } else if (Number(c.notnull) && c.dflt_value === null) {
      names.push(name);
      args.push(valueFor(name, String(c.type)));
    }
  }
  await db.execute({
    sql: `INSERT INTO "${table}" (${names.map((n) => `"${n}"`).join(", ")}) VALUES (${names.map(() => "?").join(", ")})`,
    args: args as never,
  });
};

const countAll = async (db: Client): Promise<Record<string, number>> => {
  const counts: Record<string, number> = {};
  for (const t of TABLES) {
    counts[t] = Number((await db.execute(`SELECT count(*) AS n FROM "${t}"`)).rows[0]!.n);
  }
  return counts;
};

describe(`migration ${TARGET} sur une base déjà remplie`, () => {
  let db: Client;
  let before: Record<string, number>;
  const dir = path.join(env.DATABASE_DIR, "migration-donnees");

  beforeAll(async () => {
    // Dossier qui ne contient que les migrations d'avant : la base a le schéma de main
    const oldMigrations = path.join(dir, "anciennes");
    fs.mkdirSync(oldMigrations, { recursive: true });
    for (const name of fs.readdirSync(MIGRATIONS).filter((n) => n < TARGET)) {
      if (fs.existsSync(path.join(MIGRATIONS, name, "migration.sql"))) {
        fs.cpSync(path.join(MIGRATIONS, name), path.join(oldMigrations, name), { recursive: true });
      }
    }
    db = createClient({ url: `file:${path.join(dir, "user.db").replace(/\\/g, "/")}` });
    await applyMigrations(db, oldMigrations);

    await insert(db, "LocalUser", { server_id: 1 });
    await insert(db, "Course", { server_id: 10 });
    await insert(db, "Section", { server_id: 20 });
    await insert(db, "Module", { server_id: 30, sectionId: 1 });
    await insert(db, "Assignment", { server_id: 40, moduleId: 1 });
    await insert(db, "AssignmentSubmission", { sync_status: "PENDING_PUSH", submissionText: "copie pas encore envoyée" });
    await insert(db, "FileResource", { moduleId: 1 });
    await insert(db, "LocalFile", { filename: "copie.pdf", submissionId: 1, assignmentId: 1, moodleUrl: "http://m/a.pdf" });
    await insert(db, "LocalFile", { filename: "sujet.pdf", fileResourceId: 1, moodleUrl: "http://m/b.pdf" });
    await insert(db, "Grade", { server_id: 50, moodleUserId: 7 });
    await insert(db, "Grade", { server_id: 51, moodleUserId: null }); // ancienne note sans élève
    await insert(db, "CalendarEvent", { courseId: 1 });
    await insert(db, "CourseParticipant", { moodleUserId: 7 });
    await insert(db, "SyncCursor");
    await insert(db, "SyncLog");

    before = await countAll(db);
    expect(await applyMigrations(db, MIGRATIONS)).toContain(TARGET);
  });

  afterAll(() => db?.close());

  it("conserve toutes les lignes, sauf les notes sans élève (recréées par la synchro)", async () => {
    const after = await countAll(db);
    for (const t of TABLES) {
      expect(after[t], t).toBe(t === "Grade" ? before[t]! - 1 : before[t]);
    }
  });

  it("garde la copie en attente d'envoi et les liens des fichiers", async () => {
    const sub = (await db.execute('SELECT sync_status, submissionText FROM "AssignmentSubmission"')).rows[0];
    expect(sub?.sync_status).toBe("PENDING_PUSH");
    expect(sub?.submissionText).toBe("copie pas encore envoyée");

    const files = (await db.execute('SELECT filename, submissionId, fileResourceId FROM "LocalFile" ORDER BY id')).rows;
    expect(files.map((f) => [f.filename, f.submissionId, f.fileResourceId])).toEqual([
      ["copie.pdf", 1, null],
      ["sujet.pdf", null, 1],
    ]);
  });

  it("réactive les clés étrangères et ne laisse aucune violation", async () => {
    expect(Number((await db.execute("PRAGMA foreign_keys")).rows[0]![0])).toBe(1);
    expect((await db.execute("PRAGMA foreign_key_check")).rows).toHaveLength(0);
  });
});

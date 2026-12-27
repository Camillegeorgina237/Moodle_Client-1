import { describe, expect, it } from "vitest";
import { masterDb } from "../../src/config/db.js";
import { createTestProfile, dbOf } from "../helpers/db.js";

const seedCourse = async (db: ReturnType<typeof dbOf>) => {
  const course = await db.course.create({ data: { title: "Maths", server_id: 501 } });
  const section = await db.section.create({ data: { courseId: course.id, name: "S1", sectionIndex: 1 } });
  const mod = await db.module.create({ data: { courseId: course.id, sectionId: section.id, name: "Devoir", modType: "assign" } });
  const assignment = await db.assignment.create({ data: { courseId: course.id, moduleId: mod.id, name: "Devoir 1" } });
  const submission = await db.assignmentSubmission.create({ data: { assignmentId: assignment.id, moodleUserId: 7 } });
  await db.localFile.create({ data: { filename: "copie.pdf", submissionId: submission.id } });
  await db.grade.create({ data: { courseId: course.id, itemName: "Total", itemType: "course", server_id: 900, moodleUserId: 7 } });
  await db.calendarEvent.create({ data: { name: "Rendu", eventType: "course", timeStart: 1, courseId: course.id } });
  await db.courseParticipant.create({ data: { courseId: course.id, moodleUserId: 7, fullname: "Élève" } });
  return { course, section, mod, assignment };
};

describe("D4 : onDelete", () => {
  it("supprimer un cours supprime tout ce qui lui appartient", async () => {
    const db = dbOf(await createTestProfile());
    const { course } = await seedCourse(db);

    await db.course.delete({ where: { id: course.id } });

    const counts = await Promise.all([
      db.section.count(), db.module.count(), db.assignment.count(), db.assignmentSubmission.count(),
      db.localFile.count(), db.grade.count(), db.calendarEvent.count(), db.courseParticipant.count(),
    ]);
    expect(counts).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it("supprimer une section ou un module garde les activités (lien mis à NULL)", async () => {
    const db = dbOf(await createTestProfile());
    const { section, mod, assignment } = await seedCourse(db);

    await db.section.delete({ where: { id: section.id } });
    expect((await db.module.findUnique({ where: { id: mod.id } }))?.sectionId).toBeNull();

    await db.module.delete({ where: { id: mod.id } });
    const kept = await db.assignment.findUnique({ where: { id: assignment.id } });
    expect(kept?.moduleId).toBeNull();
    expect(await db.assignmentSubmission.count()).toBe(1); // les copies restent
  });
});

describe("D5 : contrainte unique de Grade", () => {
  it("refuse un doublon (même item, même élève)", async () => {
    const db = dbOf(await createTestProfile());
    const course = await db.course.create({ data: { title: "Physique" } });
    const grade = { courseId: course.id, itemName: "Total", itemType: "course", server_id: 77, moodleUserId: 3 };
    await db.grade.create({ data: grade });
    await expect(db.grade.create({ data: grade })).rejects.toThrow();
  });

  it("refuse une note sans élève ou sans item (colonnes obligatoires)", async () => {
    const db = dbOf(await createTestProfile());
    const course = await db.course.create({ data: { title: "Chimie" } });
    await expect(
      db.$executeRawUnsafe(
        `INSERT INTO "Grade" ("courseId","itemName","itemType","server_id","moodleUserId","local_updated_at") VALUES (${course.id},'T','course',5,NULL,CURRENT_TIMESTAMP)`
      )
    ).rejects.toThrow();
  });
});

describe("D9 : une seule ligne LocalUser par base", () => {
  it("le trigger refuse un deuxième utilisateur local", async () => {
    const db = dbOf(await createTestProfile());
    await expect(
      db.localUser.create({
        data: { email: "intrus@example.com", username: "intrus", name: "Intrus", clientPasswordHash: "x", moodleToken: "x" },
      })
    ).rejects.toThrow(); // Prisma traduit le RAISE du trigger en erreur de contrainte
    expect(await db.localUser.count()).toBe(1);
  });
});

describe("D6 : index", () => {
  it("les clés étrangères et sync_status sont indexés", async () => {
    const db = dbOf(await createTestProfile());
    const rows = await db.$queryRawUnsafe<{ name: string }[]>(
      "SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE '%_idx'"
    );
    const names = rows.map((r) => r.name);
    for (const expected of [
      "Section_courseId_idx", "Module_courseId_idx", "Module_sectionId_idx", "Assignment_courseId_idx",
      "LocalFile_submissionId_idx", "AssignmentSubmission_sync_status_idx", "Grade_courseId_idx",
    ]) {
      expect(names).toContain(expected);
    }
  });
});

describe("D8 : rôle du registre en enum", () => {
  it("master.db n'accepte que STUDENT, TEACHER ou ADMIN", async () => {
    const p = await createTestProfile({ role: "TEACHER" });
    expect((await masterDb.profile.findUnique({ where: { email: p.email } }))?.role).toBe("TEACHER");
    await expect(
      masterDb.profile.update({ where: { email: p.email }, data: { role: "teacher" as never } })
    ).rejects.toThrow();
  });
});

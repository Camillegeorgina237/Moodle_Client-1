import { describe, expect, it } from "vitest";
import { pullGrades } from "../../src/sync/pull/pullGrades.js";
import { createAssignment, createCourse } from "../helpers/api.js";
import { createTestProfile, dbOf } from "../helpers/db.js";
import { mockMoodle, syncContext } from "../helpers/sync.js";

const item = (id: number, graderaw: number | null, extra: object = {}) => ({
  id, itemname: `Item ${id}`, itemtype: "mod", graderaw, grademax: 20, percentageformatted: "-", ...extra,
});

describe("Réception des notes de Moodle", () => {
  it("lit les notes, y compris non notées et en pourcentage français", async () => {
    const p = await createTestProfile();
    await createCourse(p);
    const moodle = mockMoodle({
      gradereport_user_get_grade_items: {
        usergrades: [{ userid: 7, gradeitems: [item(1, 16, { percentageformatted: "80,00 %" }), item(2, null)] }],
      },
    });
    const { ctx } = syncContext(p);
    expect((await pullGrades(ctx)).pulled).toBe(2);
    expect(await dbOf(p).grade.findMany({ orderBy: { server_id: "asc" } })).toMatchObject([
      { grade: 16, maxGrade: 20, percentage: 80 },
      { grade: null, percentage: null },
    ]);
    // L'étudiant ne demande que ses propres notes
    expect(moodle.mock.calls[0]?.[1]).toMatchObject({ userid: ctx.moodleUserId });
    // Rien n'a changé : la synchro suivante n'écrit rien
    expect((await pullGrades(ctx)).pulled).toBe(0);
  });

  it("l'enseignant reçoit une ligne par élève, et les lignes disparues de Moodle sont retirées", async () => {
    const prof = await createTestProfile({ role: "TEACHER" });
    await createCourse(prof);
    const { ctx } = syncContext(prof);
    const classe = (...eleves: number[]) => mockMoodle({
      gradereport_user_get_grade_items: { usergrades: eleves.map((userid) => ({ userid, gradeitems: [item(1, 10)] })) },
    });

    const moodle = classe(7, 8);
    await pullGrades(ctx);
    expect(moodle.mock.calls[0]?.[1]).not.toHaveProperty("userid");
    expect(await dbOf(prof).grade.count()).toBe(2);

    classe(8);
    await pullGrades(ctx);
    expect((await dbOf(prof).grade.findMany()).map((g) => g.moodleUserId)).toEqual([8]);
  });

  it("reporte la note sur la copie de l'élève", async () => {
    const p = await createTestProfile();
    const devoir = await createAssignment(p, (await createCourse(p)).id);
    await dbOf(p).assignmentSubmission.create({
      data: { assignmentId: devoir.id, moodleUserId: 7, state: "SUBMITTED", sync_status: "SYNCED" },
    });
    mockMoodle({
      gradereport_user_get_grade_items: {
        usergrades: [{
          userid: 7,
          gradeitems: [item(1, 13, { itemmodule: "assign", iteminstance: devoir.server_id, feedback: "Bien" })],
        }],
      },
    });
    await pullGrades(syncContext(p).ctx);
    expect(await dbOf(p).assignmentSubmission.findFirstOrThrow()).toMatchObject({
      state: "GRADED", grade: 13, feedback: "Bien",
    });
  });

  it("garde les notes locales si Moodle est injoignable", async () => {
    const p = await createTestProfile();
    const course = await createCourse(p);
    await dbOf(p).grade.create({
      data: { courseId: course.id, itemName: "TP", itemType: "assign", moodleUserId: 7, server_id: 1, grade: 14 },
    });
    mockMoodle({});
    await pullGrades(syncContext(p).ctx);
    expect(await dbOf(p).grade.count()).toBe(1);
  });
});

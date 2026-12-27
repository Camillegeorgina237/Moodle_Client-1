import { describe, expect, it } from "vitest";
import { apiAs, createAssignment, createCourse } from "../helpers/api.js";
import { createTestProfile, dbOf } from "../helpers/db.js";
import type { Role } from "../../src/types/auth.js";

const setup = async (role: Role) => {
  const p = await createTestProfile({ role });
  const course = await createCourse(p);
  const devoir = await createAssignment(p, course.id, { maxGrade: 20 });
  const copie = await dbOf(p).assignmentSubmission.create({
    data: { assignmentId: devoir.id, moodleUserId: 7, state: "SUBMITTED", sync_status: "SYNCED" },
  });
  return { p, devoir, copie, noter: (body: object) => apiAs(p, "put", `/submissions/${copie.id}/grade`).send(body) };
};

describe("Notation par l'enseignant", () => {
  it("enregistre la note et le commentaire, à envoyer à Moodle", async () => {
    const { noter } = await setup("TEACHER");
    const res = await noter({ grade: 15.5, feedback: " Bon travail " });
    expect(res.status).toBe(200);
    expect(res.body.submission).toMatchObject({
      grade: 15.5, feedback: "Bon travail", state: "GRADED", sync_status: "PENDING_PUSH",
    });
  });

  it("accepte 0 et la note maximale, refuse ce qui est hors barème", async () => {
    const { p, copie, noter } = await setup("TEACHER");
    for (const grade of [-1, 20.5, "abc", undefined]) expect((await noter({ grade })).status).toBe(400);
    expect((await dbOf(p).assignmentSubmission.findUniqueOrThrow({ where: { id: copie.id } })).grade).toBeNull();
    for (const grade of [0, 20]) expect((await noter({ grade })).status).toBe(200);
  });

  it("404 pour une copie inconnue", async () => {
    const { p } = await setup("TEACHER");
    expect((await apiAs(p, "put", "/submissions/999/grade").send({ grade: 10 })).status).toBe(404);
  });
});

describe("GET /submissions", () => {
  const ajouterNotes = async (role: Role) => {
    const { p, devoir } = await setup(role);
    const moi = (await dbOf(p).localUser.findFirstOrThrow()).moodleUserId;
    await dbOf(p).assignmentSubmission.createMany({
      data: [
        { assignmentId: devoir.id, moodleUserId: moi, state: "GRADED", grade: 12 },
        { assignmentId: devoir.id, moodleUserId: 8, state: "GRADED", grade: 18 },
      ],
    });
    const { body } = await apiAs(p, "get", "/submissions");
    return body.grades.map((g: { grade: number }) => g.grade).sort();
  };

  it("l'étudiant ne reçoit que ses notes", async () => {
    expect(await ajouterNotes("STUDENT")).toEqual([12]);
  });

  it("l'enseignant reçoit toutes les copies notées", async () => {
    expect(await ajouterNotes("TEACHER")).toEqual([12, 18]);
  });
});

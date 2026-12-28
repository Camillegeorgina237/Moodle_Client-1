import { describe, expect, it } from "vitest";
import { pullCourseParticipants } from "../../src/sync/pull/pullCourseParticipants.js";
import { apiAs, createCourse } from "../helpers/api.js";
import { createTestProfile, dbOf, type TestProfile } from "../helpers/db.js";
import { mockMoodle, syncContext } from "../helpers/sync.js";

const inscrits = [
  { id: 1, fullname: "Zoé Étudiante", email: "zoe@ecole.cm", roles: [{ roleid: 5, shortname: "student" }] },
  { id: 2, fullname: "Paul Prof", email: "paul@ecole.cm", roles: [{ roleid: 3, shortname: "editingteacher" }] },
  { id: 3, fullname: "Alain Étudiant", email: "alain@ecole.cm", roles: [{ roleid: 5, shortname: "student" }] },
];

const synchroniser = async (p: TestProfile) => {
  const course = await createCourse(p);
  await dbOf(p).courseEnrollment.updateMany({ data: { syncEnabled: true } });
  mockMoodle({ core_enrol_get_enrolled_users: inscrits });
  const { ctx } = syncContext(p);
  await pullCourseParticipants(ctx);
  return course;
};

describe("Participants d'un cours", () => {
  it("un étudiant voit les noms et les rôles, enseignants d'abord, sans aucun email", async () => {
    const p = await createTestProfile();
    const course = await synchroniser(p);

    const res = await apiAs(p, "get", `/courses/${course.id}/participants`);
    expect(res.status).toBe(200);
    expect(res.body.participants.map((x: { fullname: string; role: string }) => [x.fullname, x.role])).toEqual([
      ["Paul Prof", "TEACHER"],
      ["Alain Étudiant", "STUDENT"],
      ["Zoé Étudiante", "STUDENT"],
    ]);
    expect(res.body.participants.every((x: object) => !("email" in x))).toBe(true);
    // Et rien n'est gardé dans sa base
    expect(await dbOf(p).courseParticipant.count({ where: { email: { not: null } } })).toBe(0);
  });

  it("un enseignant voit aussi les emails", async () => {
    const prof = await createTestProfile({ role: "TEACHER" });
    const course = await synchroniser(prof);
    const res = await apiAs(prof, "get", `/courses/${course.id}/participants`);
    expect(res.body.participants.find((x: { fullname: string }) => x.fullname === "Zoé Étudiante"))
      .toMatchObject({ email: "zoe@ecole.cm", role: "STUDENT" });
  });
});

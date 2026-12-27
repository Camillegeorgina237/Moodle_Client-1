import { describe, expect, it } from "vitest";
import { apiAs, createCourse } from "../helpers/api.js";
import { createTestProfile, dbOf } from "../helpers/db.js";

describe("Cours locaux", () => {
  it("crée un cours avec ses sections, prêt à être envoyé à Moodle", async () => {
    const prof = await createTestProfile({ role: "TEACHER" });
    const res = await apiAs(prof, "post", "/courses").send({ title: "Bases de données", numSections: 3 });

    expect(res.status).toBe(201);
    expect(res.body.course).toMatchObject({ title: "Bases de données", sync_status: "PENDING_PUSH", server_id: null });
    expect(res.body.course.sections.map((s: { name: string }) => s.name)).toEqual([
      "Général", "Section 1", "Section 2", "Section 3",
    ]);

    // Pas encore sur Moodle, mais déjà visible par son auteur
    const liste = await apiAs(prof, "get", "/courses");
    expect(liste.body.courses).toHaveLength(1);
    const participants = await apiAs(prof, "get", `/courses/${res.body.course.id}/participants`);
    expect(participants.body.participants).toEqual([expect.objectContaining({ email: prof.email })]);
  });

  it("refuse un cours sans titre", async () => {
    const prof = await createTestProfile({ role: "TEACHER" });
    expect((await apiAs(prof, "post", "/courses").send({ summary: "x" })).status).toBe(400);
  });

  it("ne montre plus un cours dont la synchronisation est désactivée", async () => {
    const p = await createTestProfile();
    const garde = await createCourse(p, "Gardé");
    const retire = await createCourse(p, "Retiré");
    expect((await apiAs(p, "delete", `/courses/${retire.server_id}/enroll`)).status).toBe(200);

    const { body } = await apiAs(p, "get", "/courses");
    expect(body.courses.map((c: { id: number }) => c.id)).toEqual([garde.id]);
    // Les données locales sont conservées
    expect(await dbOf(p).course.count()).toBe(2);
  });

  it("chaque profil ne voit que ses propres cours", async () => {
    const alice = await createTestProfile();
    const bob = await createTestProfile();
    await createCourse(alice, "Cours d'Alice");
    expect((await apiAs(alice, "get", "/courses")).body.courses).toHaveLength(1);
    expect((await apiAs(bob, "get", "/courses")).body.courses).toEqual([]);
  });

  it("404 pour un cours absent de la base locale", async () => {
    const p = await createTestProfile();
    expect((await apiAs(p, "get", "/courses/999")).status).toBe(404);
  });

  it("les notes du cours portent le nom de l'élève", async () => {
    const prof = await createTestProfile({ role: "TEACHER" });
    const course = await createCourse(prof);
    await dbOf(prof).courseParticipant.create({ data: { courseId: course.id, moodleUserId: 7, fullname: "Zoé" } });
    await dbOf(prof).grade.create({
      data: { courseId: course.id, itemName: "TP", itemType: "assign", moodleUserId: 7, server_id: 1, grade: 14 },
    });
    const { body } = await apiAs(prof, "get", `/courses/${course.id}/grades`);
    expect(body.grades).toEqual([expect.objectContaining({ grade: 14, studentName: "Zoé" })]);
  });
});

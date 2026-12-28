import { describe, expect, it } from "vitest";
import { apiAs, createCourse } from "../helpers/api.js";
import { createTestProfile, dbOf } from "../helpers/db.js";

describe("Historique et éléments en attente", () => {
  it("liste les modifications pas encore envoyées, la plus récente d'abord", async () => {
    const p = await createTestProfile();
    const db = dbOf(p);
    const user = await db.localUser.findFirstOrThrow();
    const course = await createCourse(p, "Analyse numérique"); // déjà sur Moodle
    // Cours créé sur cet ordinateur, pas encore envoyé
    await db.course.create({ data: { title: "Cours local", sync_status: "PENDING_PUSH" } });
    const devoir = await db.assignment.create({ data: { courseId: course.id, name: "TP Newton", server_id: 501 } });

    await db.assignmentSubmission.create({
      data: { assignmentId: devoir.id, moodleUserId: user.moodleUserId, state: "SUBMITTED", sync_status: "PENDING_PUSH" },
    });
    // Copie d'un autre élève : pas envoyée par ce profil, donc pas listée
    await db.assignmentSubmission.create({
      data: { assignmentId: devoir.id, moodleUserId: 999, state: "SUBMITTED", sync_status: "PENDING_PUSH" },
    });
    await db.calendarEvent.create({
      data: { name: "Révisions", eventType: "user", timeStart: 1_800_000_000, isDeleted: true, sync_status: "PENDING_PUSH" },
    });
    // Déjà synchronisé : pas listé
    await db.calendarEvent.create({ data: { name: "Ancien", eventType: "user", timeStart: 1, sync_status: "SYNCED" } });

    const { status, body } = await apiAs(p, "get", "/sync/pending");
    expect(status).toBe(200);
    const vus = body.items.map((i: { kind: string; label: string; detail: string | null }) => [i.kind, i.label, i.detail]);
    expect(vus).toEqual(expect.arrayContaining([
      ["course", "Cours local", null],
      ["submission", "TP Newton", "SUBMITTED"],
      ["event", "Révisions", "deleted"],
    ]));
    expect(vus).toHaveLength(3);
    expect(body.items.find((i: { kind: string }) => i.kind === "submission"))
      .toMatchObject({ courseTitle: "Analyse numérique", status: "PENDING_PUSH" });
  });

  it("montre les corrections en attente avec le nom de l'élève", async () => {
    const prof = await createTestProfile({ role: "TEACHER" });
    const db = dbOf(prof);
    const course = await createCourse(prof);
    await db.course.update({ where: { id: course.id }, data: { sync_status: "SYNCED", server_id: 42 } });
    const devoir = await db.assignment.create({ data: { courseId: course.id, name: "Projet", server_id: 502 } });
    await db.courseParticipant.create({ data: { courseId: course.id, moodleUserId: 7, fullname: "Zoé Ndi" } });
    await db.assignmentSubmission.create({
      data: { assignmentId: devoir.id, moodleUserId: 7, state: "GRADED", grade: 15, sync_status: "PENDING_PUSH" },
    });

    const { body } = await apiAs(prof, "get", "/sync/pending");
    expect(body.items).toEqual([expect.objectContaining({ kind: "grade", label: "Projet", detail: "Zoé Ndi" })]);
  });

  it("rien en attente : liste vide", async () => {
    const p = await createTestProfile();
    expect((await apiAs(p, "get", "/sync/pending")).body.items).toEqual([]);
  });

  it("une synchro restée « en cours » après un arrêt est affichée comme interrompue", async () => {
    const p = await createTestProfile();
    const db = dbOf(p);
    await db.syncLog.create({ data: { userId: p.id, status: "RUNNING", startedAt: new Date(Date.now() - 3600e3) } });
    await db.syncLog.create({ data: { userId: p.id, status: "SUCCESS", pulled: 12, finishedAt: new Date() } });

    const { body } = await apiAs(p, "get", "/sync/logs");
    expect(body.logs.map((l: { status: string }) => l.status)).toEqual(["SUCCESS", "INTERRUPTED"]);
  });
});

import { describe, expect, it } from "vitest";
import { pushAssignmentGrades } from "../../src/sync/push/pushAssignmentGrades.js";
import { pushCalendarEvents } from "../../src/sync/push/pushCalendarEvents.js";
import { createAssignment, createCourse } from "../helpers/api.js";
import { createTestProfile, dbOf } from "../helpers/db.js";
import { mockMoodle, syncContext } from "../helpers/sync.js";
import type { Role } from "../../src/types/auth.js";

describe("Envoi des notes à Moodle", () => {
  const setup = async (role: Role) => {
    const p = await createTestProfile({ role });
    const devoir = await createAssignment(p, (await createCourse(p)).id);
    const copie = await dbOf(p).assignmentSubmission.create({
      data: { assignmentId: devoir.id, moodleUserId: 7, state: "GRADED", grade: 0, feedback: "À revoir" },
    });
    const statut = async () =>
      (await dbOf(p).assignmentSubmission.findUniqueOrThrow({ where: { id: copie.id } })).sync_status;
    return { devoir, statut, ...syncContext(p) };
  };

  it("envoie la note (même 0) et le commentaire, puis marque la copie synchronisée", async () => {
    const { devoir, statut, ctx } = await setup("TEACHER");
    const moodle = mockMoodle({ mod_assign_save_grade: null });
    expect(await pushAssignmentGrades(ctx)).toEqual({ pushed: 1, conflicts: 0 });
    expect(moodle).toHaveBeenCalledWith(
      "mod_assign_save_grade",
      expect.objectContaining({ assignmentid: devoir.server_id, userid: 7, grade: 0 }),
      "test-moodle-token",
    );
    expect(await statut()).toBe("SYNCED");

    // Rien à renvoyer à la synchro suivante
    expect((await pushAssignmentGrades(ctx)).pushed).toBe(0);
  });

  it("garde la note à envoyer si Moodle la refuse, et signale l'erreur", async () => {
    const { statut, ctx, events } = await setup("TEACHER");
    mockMoodle({ mod_assign_save_grade: new Error("refusé") });
    expect((await pushAssignmentGrades(ctx)).pushed).toBe(0);
    expect(await statut()).toBe("PENDING_PUSH");
    expect(events).toContainEqual(expect.objectContaining({ step: "PUSH_ERROR", error: "refusé" }));
  });

  it("un étudiant n'envoie jamais de note", async () => {
    const { ctx } = await setup("STUDENT");
    const moodle = mockMoodle({ mod_assign_save_grade: null });
    expect((await pushAssignmentGrades(ctx)).pushed).toBe(0);
    expect(moodle).not.toHaveBeenCalled();
  });
});

describe("Envoi du calendrier à Moodle", () => {
  const evenement = { name: "Révisions", eventType: "user", timeStart: 1000, sync_status: "PENDING_PUSH" } as const;

  it("crée l'événement et garde son identifiant Moodle", async () => {
    const p = await createTestProfile();
    await dbOf(p).calendarEvent.create({ data: evenement });
    mockMoodle({ core_calendar_create_calendar_events: { events: [{ id: 77, timemodified: 5000 }] } });
    expect((await pushCalendarEvents(syncContext(p).ctx)).pushed).toBe(1);
    expect(await dbOf(p).calendarEvent.findFirstOrThrow()).toMatchObject({ server_id: 77, sync_status: "SYNCED" });
  });

  it("supprime sur Moodle l'événement masqué, puis en local", async () => {
    const p = await createTestProfile();
    await dbOf(p).calendarEvent.create({ data: { ...evenement, server_id: 88, isDeleted: true } });
    const moodle = mockMoodle({
      core_calendar_get_calendar_events: { events: [] },
      core_calendar_delete_calendar_events: null,
    });
    await pushCalendarEvents(syncContext(p).ctx);
    expect(moodle).toHaveBeenCalledWith(
      "core_calendar_delete_calendar_events",
      { events: [expect.objectContaining({ eventid: 88 })] },
      expect.any(String),
    );
    expect(await dbOf(p).calendarEvent.count()).toBe(0);
  });

  it("garde l'événement si Moodle est injoignable", async () => {
    const p = await createTestProfile();
    await dbOf(p).calendarEvent.create({ data: evenement });
    mockMoodle({});
    const { ctx, events } = syncContext(p);
    expect((await pushCalendarEvents(ctx)).pushed).toBe(0);
    expect((await dbOf(p).calendarEvent.findFirstOrThrow()).sync_status).toBe("PENDING_PUSH");
    expect(events.some((e) => e.step === "PUSH_ERROR")).toBe(true);
  });
});

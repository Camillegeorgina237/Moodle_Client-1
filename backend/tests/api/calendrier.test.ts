import { describe, expect, it } from "vitest";
import { apiAs } from "../helpers/api.js";
import { createTestProfile, dbOf } from "../helpers/db.js";

describe("Calendrier", () => {
  it("crée un événement personnel, même si un autre type est demandé", async () => {
    const p = await createTestProfile();
    const res = await apiAs(p, "post", "/events").send({ name: " Révisions ", timeStart: 1000, eventType: "site" });
    expect(res.status).toBe(201);
    expect(res.body.event).toMatchObject({ name: "Révisions", eventType: "user", sync_status: "PENDING_PUSH" });
  });

  it("refuse un événement sans nom ou sans date valide", async () => {
    const p = await createTestProfile();
    expect((await apiAs(p, "post", "/events").send({ timeStart: 1000 })).status).toBe(400);
    expect((await apiAs(p, "post", "/events").send({ name: "x", timeStart: "demain" })).status).toBe(400);
  });

  it("une modification partielle garde les autres champs", async () => {
    const p = await createTestProfile();
    const { body } = await apiAs(p, "post", "/events").send({ name: "Oral", timeStart: 1000, timeDuration: 60 });
    const res = await apiAs(p, "put", `/events/${body.event.id}`).send({ name: "Oral blanc" });
    expect(res.body.event).toMatchObject({ name: "Oral blanc", timeStart: 1000, timeDuration: 60 });
  });

  it("interdit de modifier ou supprimer un événement du cours", async () => {
    const p = await createTestProfile();
    const e = await dbOf(p).calendarEvent.create({ data: { name: "Examen", eventType: "course", timeStart: 1 } });
    expect((await apiAs(p, "put", `/events/${e.id}`).send({ name: "Annulé" })).status).toBe(403);
    expect((await apiAs(p, "delete", `/events/${e.id}`)).status).toBe(403);
  });

  it("supprime tout de suite un événement local, et masque celui qui existe sur Moodle", async () => {
    const p = await createTestProfile();
    const data = { name: "x", eventType: "user", timeStart: 1 };
    const local = await dbOf(p).calendarEvent.create({ data });
    const surMoodle = await dbOf(p).calendarEvent.create({ data: { ...data, server_id: 55 } });

    for (const e of [local, surMoodle]) expect((await apiAs(p, "delete", `/events/${e.id}`)).status).toBe(200);

    expect(await dbOf(p).calendarEvent.findMany()).toEqual([
      expect.objectContaining({ id: surMoodle.id, isDeleted: true, sync_status: "PENDING_PUSH" }),
    ]);
    expect((await apiAs(p, "get", "/events")).body.events).toEqual([]);
    expect((await apiAs(p, "delete", `/events/${surMoodle.id}`)).status).toBe(404);
  });

  it("filtre par période et trie par date", async () => {
    const p = await createTestProfile();
    for (const timeStart of [300, 100, 200]) {
      await dbOf(p).calendarEvent.create({ data: { name: `e${timeStart}`, eventType: "user", timeStart } });
    }
    const noms = async (query: string) =>
      (await apiAs(p, "get", `/events${query}`)).body.events.map((e: { name: string }) => e.name);
    expect(await noms("")).toEqual(["e100", "e200", "e300"]);
    expect(await noms("?endAfter=150&startBefore=250")).toEqual(["e200"]);
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalCourse, getAllLocalCourses, getCourseById } from "@/services/courses.service";
import { formatEventsForCalendar, groupEventsByDate } from "@/services/events.service";
import { checkMoodleStatus } from "@/services/moodle.service";
import { isStaffRole, userRole } from "@/services/user.service";
import { mockApi, status } from "../helpers/api";

beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));

describe("Cours", () => {
  it("transforme le formulaire de création pour l'API", async () => {
    const requetes = mockApi({ "POST /courses": status(201, { course: { id: 1 }, message: "ok" }) });
    await createLocalCourse({
      nomComplet: "Réseaux", nomAbrege: "RES", resume: "Intro", visibilite: "Afficher", nombreDeSection: 4,
      dateDebut: { jour: "15", mois: "sep", annee: 2026, hh: "08", mm: "30" },
      dateFin: { actif: false },
    });
    const envoi = Object.fromEntries(requetes[0].body);
    expect(envoi).toMatchObject({ title: "Réseaux", shortName: "RES", summary: "Intro", visible: "true", numSections: "4" });
    expect(Number(envoi.startDate)).toBe(new Date(2026, 8, 15, 8, 30).getTime() / 1000);
    expect(envoi).not.toHaveProperty("endDate");
  });

  it("renvoie toujours une liste, et transmet les erreurs", async () => {
    mockApi({ "GET /courses": {}, "GET /courses/9": status(404, { error: "Course not found locally." }) });
    expect(await getAllLocalCourses()).toEqual([]);
    await expect(getCourseById(9)).rejects.toMatchObject({ status: 404 });
    await expect(getCourseById()).rejects.toThrow("courseId est requis");
  });
});

describe("Calendrier", () => {
  it("convertit les dates Moodle (secondes) et regroupe par jour", () => {
    const aMidi = (jour) => new Date(2026, 11, jour, 12).getTime() / 1000;
    const events = formatEventsForCalendar([
      { id: 1, name: "TP", timeStart: aMidi(24) },
      { id: 2, name: "Oral", timeStart: aMidi(24), eventType: "user" },
      { id: 3, name: "Examen", timeStart: aMidi(5) },
    ]);
    expect(events[0].date).toEqual(new Date(2026, 11, 24, 12));
    const jours = groupEventsByDate(events);
    expect(Object.keys(jours).sort()).toEqual(["2026-12-05", "2026-12-24"]);
    expect(jours["2026-12-24"].map((e) => e.label)).toEqual(["TP", "Oral"]);
    expect(formatEventsForCalendar(undefined)).toEqual([]);
  });
});

describe("Rôle et état de Moodle", () => {
  it("un admin a les droits enseignant, quelle que soit la casse", () => {
    for (const role of ["TEACHER", "teacher", "ADMIN"]) expect(isStaffRole(role)).toBe(true);
    for (const role of ["STUDENT", "", null, undefined]) expect(isStaffRole(role)).toBe(false);
  });

  it("mémorise le rôle en minuscules", () => {
    expect(userRole({ user: { role: "ADMIN" } })).toBe("admin");
    expect(userRole()).toBe("admin");
  });

  it("Moodle est hors ligne si le backend le dit, ou ne répond pas", async () => {
    mockApi({ "GET /auth/moodle-status": { reachable: true } });
    expect(await checkMoodleStatus()).toBe(true);
    mockApi({ "GET /auth/moodle-status": { reachable: false } });
    expect(await checkMoodleStatus()).toBe(false);
    mockApi({ "GET /auth/moodle-status": status(500) });
    expect(await checkMoodleStatus()).toBe(false);
  });
});

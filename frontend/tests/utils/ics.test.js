import { describe, expect, it } from "vitest";
import { buildCalendar, foldLine, icsDate, icsEscape, selectDeadlines } from "@/utils/ics";

const now = Date.UTC(2026, 11, 28, 12, 0, 0) / 1000;
const jour = 86400;
const cours = { title: "Analyse numérique" };
const devoir = (id, extra = {}) => ({ id, server_id: 900 + id, name: `TP ${id}`, dueDate: now + id * jour, course: cours, ...extra });
const aRendre = (a) => !a.rendu;

describe("Fichier .ics des échéances", () => {
  it("garde les devoirs à venir encore à rendre et les événements, sans doublon de devoir", () => {
    const choisis = selectDeadlines({
      assignments: [devoir(2), devoir(1, { rendu: true }), devoir(3, { dueDate: now - jour }), devoir(4, { dueDate: null })],
      events: [
        { id: 1, name: "Partiel", timeStart: now + 5 * jour, timeDuration: 7200, eventType: "course" },
        { id: 2, name: "TP 2 est à remettre", timeStart: now + 2 * jour, eventType: "due" },
        { id: 3, name: "Supprimé", timeStart: now + jour, eventType: "user", isDeleted: true },
      ],
      nowSec: now,
      isTodo: aRendre,
    });
    expect(choisis.map((d) => d.source.name)).toEqual(["TP 2", "Partiel"]);

    const avecRendus = selectDeadlines({ assignments: [devoir(2), devoir(1, { rendu: true })], nowSec: now, includeSubmitted: true, isTodo: aRendre });
    expect(avecRendus).toHaveLength(2);
  });

  it("écrit un calendrier valide : dates UTC, UID stable, rappels, texte échappé", () => {
    const ics = buildCalendar(
      selectDeadlines({ assignments: [devoir(1, { intro: "<p>Exercices 1, 2 ; 3</p>" })], nowSec: now }),
      { nowSec: now },
    );
    const lignes = ics.split("\r\n");
    expect(lignes[0]).toBe("BEGIN:VCALENDAR");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(lignes).toContain("UID:assign-901@moodle-client.local");
    expect(lignes).toContain(`DTSTART:${icsDate(now + jour)}`);
    expect(icsDate(now)).toBe("20261228T120000Z");
    expect(lignes).toContain("SUMMARY:À rendre : TP 1 (Analyse numérique)");
    expect(ics).toContain("Exercices 1\\, 2 \\; 3");
    expect(lignes.filter((l) => l === "BEGIN:VALARM")).toHaveLength(2);
    expect(lignes).toContain("TRIGGER:-P1D");

    const sansRappel = buildCalendar(selectDeadlines({ assignments: [devoir(1)], nowSec: now }), { nowSec: now, alarms: false });
    expect(sansRappel).not.toContain("VALARM");
  });

  it("échappe et replie les longues lignes à 75 octets, accents compris", () => {
    expect(icsEscape("a\\b;c,d\ne")).toBe("a\\\\b\\;c\\,d\\ne");
    const longue = `DESCRIPTION:${"é".repeat(60)}`;
    const repliee = foldLine(longue);
    const morceaux = repliee.split("\r\n");
    expect(morceaux.length).toBeGreaterThan(1);
    for (const m of morceaux) expect(new TextEncoder().encode(m).length).toBeLessThanOrEqual(75);
    expect(morceaux.slice(1).every((m) => m.startsWith(" "))).toBe(true);
    expect(morceaux.map((m, i) => (i ? m.slice(1) : m)).join("")).toBe(longue);
  });
});

import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Toaster } from "sonner";
import useDeadlineReminders from "@/hooks/useDeadlineReminders";
import { computeDueReminders, DEFAULT_REMINDER_SETTINGS } from "@/utils/reminders";
import { setLocalUser } from "@/utils/api.utils";
import { mockApi } from "../helpers/api";
import { renderAvecSession } from "../helpers/render";

const H = 3600;
const now = 1_800_000_000;
const todo = () => true;
const devoir = (id, dansSec, extra = {}) => ({ id, name: `Devoir ${id}`, dueDate: now + dansSec, ...extra });
const calculer = (devoirs, opts = {}) =>
  computeDueReminders(devoirs, { nowSec: now, settings: DEFAULT_REMINDER_SETTINGS, sent: {}, isTodo: todo, ...opts });

describe("Rappels : calcul", () => {
  it("rappelle la veille, puis 2 h avant, une seule fois chacun", () => {
    const d = devoir(1, 20 * H);
    const veille = calculer([d]);
    expect(veille.reminders.map((r) => r.lead)).toEqual(["day"]);
    expect(calculer([d], { sent: veille.sent }).reminders).toEqual([]);

    const deuxHeures = computeDueReminders([d], {
      nowSec: now + 19 * H, settings: DEFAULT_REMINDER_SETTINGS, sent: veille.sent, isTodo: todo,
    });
    expect(deuxHeures.reminders.map((r) => r.lead)).toEqual(["hours"]);
  });

  it("une seule notification si l'application s'ouvre 1 h avant", () => {
    const r = calculer([devoir(1, H)]);
    expect(r.reminders.map((x) => x.lead)).toEqual(["hours"]);
    expect(Object.keys(r.sent)).toHaveLength(2);
  });

  it("ignore les devoirs rendus, passés, sans date ou trop lointains", () => {
    const r = calculer(
      [devoir(1, H, { rendu: true }), devoir(2, -H), { id: 3, name: "Sans date" }, devoir(4, 3 * 24 * H)],
      { isTodo: (a) => !a.rendu },
    );
    expect(r.reminders).toEqual([]);
  });

  it("respecte les réglages et repart si l'échéance est prolongée", () => {
    expect(calculer([devoir(1, H)], { settings: { ...DEFAULT_REMINDER_SETTINGS, enabled: false } }).reminders).toEqual([]);
    expect(calculer([devoir(1, 20 * H)], { settings: { enabled: true, leads: { day: false, hours: true } } }).reminders).toEqual([]);

    // Rappel envoyé pour une échéance dans 1 h, puis l'enseignant prolonge de 4 h : nouveau rappel
    const premier = calculer([devoir(1, H)]);
    expect(calculer([devoir(1, H)], { sent: premier.sent }).reminders).toEqual([]);
    expect(calculer([devoir(1, 5 * H)], { sent: premier.sent }).reminders.map((r) => r.lead)).toEqual(["day"]);
  });
});

function Rappels() {
  useDeadlineReminders();
  return <Toaster />;
}

describe("Rappels : affichage", () => {
  const etudiante = { id: 1, name: "Amina", role: "STUDENT", moodleUserId: 7 };
  beforeEach(() => { localStorage.clear(); setLocalUser(etudiante); });
  afterEach(() => localStorage.clear());

  const api = (dueDate) => ({
    "GET /courses": { courses: [{ id: 1, title: "Analyse numérique" }] },
    "GET /courses/1/assignments": { assignments: [{ id: 11, courseId: 1, name: "TP Newton", dueDate }] },
    "GET /submissions": { submissions: [] },
  });

  it("affiche un rappel et ouvre le devoir", async () => {
    mockApi(api(Math.floor(Date.now() / 1000) + 90 * 60));
    renderAvecSession(<Rappels />, { user: etudiante }, { route: "/app" });
    expect(await screen.findByText("À rendre bientôt : TP Newton")).toBeInTheDocument();
    expect(screen.getByText(/Échéance dans 2 heures · Analyse numérique/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ouvrir" }));
    expect(screen.getByTestId("adresse")).toHaveTextContent("/app/assignment/11");
  });

  it("rien pour un enseignant", async () => {
    const requetes = mockApi(api(Math.floor(Date.now() / 1000) + 60 * 60));
    renderAvecSession(<Rappels />, { user: { ...etudiante, role: "TEACHER" } }, { route: "/app" });
    await new Promise((r) => setTimeout(r, 100));
    expect(requetes).toHaveLength(0);
  });
});

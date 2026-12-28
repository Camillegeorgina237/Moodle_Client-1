import { getLocalUser } from "@/utils/api.utils";

/**
 * Rappels d'échéance : logique pure (testable) + mémoire par profil.
 * Plusieurs personnes peuvent partager l'ordinateur : réglages et rappels déjà
 * envoyés sont rangés sous l'identifiant du profil.
 */

const HOUR = 3600;

/** Moments de rappel proposés, du plus tôt au plus tard (en secondes avant l'échéance). */
export const REMINDER_LEADS = [
  { key: "day", seconds: 24 * HOUR },
  { key: "hours", seconds: 2 * HOUR },
];

export const DEFAULT_REMINDER_SETTINGS = { enabled: true, leads: { day: true, hours: true } };

const profileKey = (name) => {
  const user = getLocalUser();
  return `${name}:${user?.id ?? user?.email ?? "anonyme"}`;
};

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Stockage plein ou bloqué : les rappels marchent quand même pour cette session
  }
}

export function loadReminderSettings() {
  const saved = readJson(profileKey("reminders:settings"), null);
  return {
    ...DEFAULT_REMINDER_SETTINGS,
    ...saved,
    leads: { ...DEFAULT_REMINDER_SETTINGS.leads, ...saved?.leads },
  };
}

export function saveReminderSettings(settings) {
  writeJson(profileKey("reminders:settings"), settings);
  window.dispatchEvent(new Event(REMINDER_SETTINGS_EVENT));
}

export const REMINDER_SETTINGS_EVENT = "moodle:reminder-settings";

/** Rappels déjà envoyés : { "devoir:échéance:moment": échéance } */
export function loadSentReminders() {
  return readJson(profileKey("reminders:sent"), {});
}

export function saveSentReminders(sent, nowSec = Date.now() / 1000) {
  // On oublie les échéances passées depuis plus d'un jour : la liste ne grossit pas
  const kept = Object.fromEntries(Object.entries(sent).filter(([, due]) => due > nowSec - 24 * HOUR));
  writeJson(profileKey("reminders:sent"), kept);
}

/**
 * Rappels à envoyer maintenant.
 * - seulement les devoirs à rendre (`isTodo`) avec une échéance future ;
 * - un seul rappel par devoir et par passage : si l'application est ouverte
 *   1 h avant l'échéance, on envoie le rappel « 2 h » et on marque aussi
 *   celui « la veille » comme fait (pas deux notifications d'un coup) ;
 * - si l'échéance change (prolongation), les rappels repartent.
 *
 * @returns {{ reminders: Array<{assignment, lead, secondsLeft}>, sent: object }}
 */
export function computeDueReminders(assignments, { nowSec, settings, sent, isTodo }) {
  const next = { ...sent };
  const reminders = [];
  if (!settings?.enabled) return { reminders, sent: next };

  const leads = REMINDER_LEADS.filter((l) => settings.leads?.[l.key]);
  if (!leads.length) return { reminders, sent: next };

  for (const assignment of assignments) {
    const due = Number(assignment?.dueDate);
    if (!due || due <= nowSec || !isTodo(assignment)) continue;
    const secondsLeft = due - nowSec;

    // Moments déjà atteints, du plus tardif (le plus proche de l'échéance) au plus tôt
    const reached = leads.filter((l) => secondsLeft <= l.seconds).sort((a, b) => a.seconds - b.seconds);
    if (!reached.length) continue;

    const keyOf = (l) => `${assignment.id}:${due}:${l.key}`;
    const closest = reached[0];
    if (!next[keyOf(closest)]) {
      reminders.push({ assignment, lead: closest.key, secondsLeft });
    }
    for (const l of reached) next[keyOf(l)] = due;
  }

  reminders.sort((a, b) => a.secondsLeft - b.secondsLeft);
  return { reminders, sent: next };
}

/** « dans 3 h », « dans 45 min », « demain à 14:00 »… */
export function formatTimeLeft(secondsLeft, t) {
  const minutes = Math.max(1, Math.round(secondsLeft / 60));
  if (minutes < 60) return t("reminders.inMinutes", { count: minutes });
  const hours = Math.round(minutes / 60);
  return t("reminders.inHours", { count: hours });
}

/** État des notifications système du navigateur. */
export function systemNotificationState() {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return window.Notification.permission; // "default" | "granted" | "denied"
}

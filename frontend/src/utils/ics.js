// Export des échéances au format iCalendar (.ics, RFC 5545), lisible par Google Agenda,
// Outlook, Apple Calendrier et les calendriers des téléphones.
// Chaque échéance garde le même UID d'un export à l'autre : en réimportant le fichier,
// les calendriers qui le gèrent mettent l'échéance à jour au lieu de la doubler.

const UID_DOMAIN = "moodle-client.local";

// Les échéances de devoirs du calendrier Moodle font doublon avec les devoirs eux-mêmes
const ASSIGNMENT_EVENT_TYPES = new Set(["due", "gradingdue"]);

/** 20261231T235900Z */
export function icsDate(seconds) {
  return new Date(seconds * 1000).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Échappe le texte d'une propriété (virgule, point-virgule, antislash, retours à la ligne) */
export function icsEscape(text) {
  return String(text ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/** Coupe une ligne à 75 octets (UTF-8), suite précédée d'une espace */
export function foldLine(line) {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const parts = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    const limit = parts.length === 0 ? 75 : 74; // la suite commence par une espace
    if (size + bytes > limit) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += char;
    size += bytes;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

const plainText = (html) =>
  String(html ?? "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const shorten = (text, max = 600) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

function alarmLines(alarms, label) {
  if (!alarms) return [];
  return [
    ["-P1D", `Demain : ${label}`],
    ["-PT2H", `Dans 2 heures : ${label}`],
  ].flatMap(([trigger, text]) => [
    "BEGIN:VALARM",
    `TRIGGER:${trigger}`,
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsEscape(text)}`,
    "END:VALARM",
  ]);
}

function eventBlock({ uid, start, end, summary, description, stamp, alarms }) {
  return [
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${icsDate(start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsEscape(summary)}`,
    ...(description ? [`DESCRIPTION:${icsEscape(description)}`] : []),
    "TRANSP:TRANSPARENT", // une échéance n'occupe pas l'agenda
    ...alarmLines(alarms, summary),
    "END:VEVENT",
  ];
}

/**
 * Échéances à exporter : devoirs (et événements) à venir, triés par date.
 * isTodo : devoir encore à rendre (les devoirs rendus ne sont gardés que si includeSubmitted).
 */
export function selectDeadlines({ assignments = [], events = [], nowSec, includeSubmitted = false, includeEvents = true, isTodo }) {
  const items = [];
  for (const a of assignments) {
    if (!a?.dueDate || a.dueDate < nowSec) continue;
    if (!includeSubmitted && isTodo && !isTodo(a)) continue;
    items.push({ kind: "assignment", start: a.dueDate, source: a });
  }
  if (includeEvents) {
    for (const e of events) {
      if (!e?.timeStart || e.isDeleted || ASSIGNMENT_EVENT_TYPES.has(e.eventType)) continue;
      const end = e.timeStart + (e.timeDuration || 0);
      if (end < nowSec) continue;
      items.push({ kind: "event", start: e.timeStart, source: e });
    }
  }
  return items.sort((x, y) => x.start - y.start);
}

/** Contenu du fichier .ics (lignes CRLF, repliées à 75 octets) */
export function buildCalendar(deadlines, { nowSec, alarms = true, calendarName = "Échéances Moodle" }) {
  const stamp = icsDate(nowSec);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ENSPY//Moodle Client//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsEscape(calendarName)}`,
  ];

  for (const { kind, source } of deadlines) {
    if (kind === "assignment") {
      const course = source.course?.title;
      const intro = shorten(plainText(source.intro));
      lines.push(...eventBlock({
        uid: `assign-${source.server_id ?? `local-${source.id}`}@${UID_DOMAIN}`,
        start: source.dueDate,
        end: source.dueDate,
        summary: course ? `À rendre : ${source.name} (${course})` : `À rendre : ${source.name}`,
        description: [course && `Cours : ${course}`, intro].filter(Boolean).join("\n\n"),
        stamp,
        alarms,
      }));
    } else {
      const course = source.course?.title;
      lines.push(...eventBlock({
        uid: `event-${source.server_id ?? `local-${source.id}`}@${UID_DOMAIN}`,
        start: source.timeStart,
        end: source.timeStart + (source.timeDuration || 0),
        summary: course ? `${source.name} (${course})` : source.name,
        description: shorten(plainText(source.description)),
        stamp,
        alarms,
      }));
    }
  }

  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

/** Propose le fichier au téléchargement */
export function downloadTextFile(content, filename, type = "text/calendar;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

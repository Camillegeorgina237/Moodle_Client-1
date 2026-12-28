// « Reprendre là où on s'était arrêté » : type de fichier, libellés et point de reprise.

const VIDEO_EXT = new Set(["mp4", "m4v", "webm", "ogv", "mov", "mkv", "avi", "3gp", "mpeg", "mpg"]);

/** "pdf" | "video" | "other" : seuls les PDF et les vidéos s'ouvrent dans le lecteur intégré */
export function fileKind({ filename, mimeType } = {}) {
  const mime = String(mimeType || "").toLowerCase();
  const ext = String(filename || "").split(".").pop()?.toLowerCase() || "";
  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  if (mime.startsWith("video/") || VIDEO_EXT.has(ext)) return "video";
  return "other";
}

/** 754 → "12:34" ; 3725 → "1:02:05" */
export function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** Où l'on en est, en clair ; null si rien d'enregistré */
export function readingLabel(kind, position, total) {
  if (position == null) return null;
  if (kind === "pdf") return total ? `Page ${Math.round(position)} / ${Math.round(total)}` : `Page ${Math.round(position)}`;
  if (kind === "video") return total ? `${formatDuration(position)} / ${formatDuration(total)}` : formatDuration(position);
  return null;
}

/** Avancement de 0 à 100 (null si inconnu) */
export function readingPercent(position, total) {
  if (position == null || !total) return null;
  return Math.min(100, Math.max(0, Math.round((position / total) * 100)));
}

/**
 * Où reprendre : page (PDF) ou seconde (vidéo).
 * Vidéo : pas de reprise pour les 5 premières secondes ni dans les 10 dernières (vidéo finie).
 */
export function resumePoint(kind, position, total) {
  if (position == null) return null;
  if (kind === "pdf") {
    const page = Math.round(position);
    return page > 1 && (!total || page <= total) ? page : null;
  }
  if (kind === "video") {
    if (position < 5) return null;
    if (total && position > total - 10) return null;
    return position;
  }
  return null;
}

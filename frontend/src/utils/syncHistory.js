// Lecture des journaux de synchronisation pour l'écran « Synchronisation ».
// Les messages d'erreur du backend sont techniques (et en anglais pour certains) :
// on en tire une phrase claire, le message brut reste visible dans « Détails ».

/** success | partial | failed | interrupted | running */
export function syncLogOutcome(log) {
  switch (log?.status) {
    case "SUCCESS":
      return log.errorMessage ? "partial" : "success";
    case "FAILED":
      return "failed";
    case "INTERRUPTED":
      return "interrupted";
    default:
      return "running";
  }
}

/** Clé de traduction (et valeurs) qui explique l'erreur en clair. */
export function describeSyncError(message = "") {
  const m = String(message);
  const notSent = m.match(/^(\d+) élément\(s\) non envoyé/);
  if (notSent) return { key: "syncPage.errors.notSent", values: { count: Number(notSent[1]) } };
  if (/not reachable|ECONNREFUSED|ENOTFOUND|fetch failed|timeout/i.test(m)) return { key: "syncPage.errors.unreachable" };
  if (/token expired|No readable Moodle token|invalidtoken/i.test(m)) return { key: "syncPage.errors.token" };
  if (/No local user/i.test(m)) return { key: "syncPage.errors.profile" };
  return { key: "syncPage.errors.generic" };
}

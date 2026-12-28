/** Émis sur window à la fin de chaque synchronisation (manuelle ou automatique). */
export const SYNC_DONE_EVENT = "moodle:sync-done";

/** Émis sur window quand une synchronisation échoue. */
export const SYNC_FAILED_EVENT = "moodle:sync-failed";

/** À émettre sur window pour lancer une synchronisation (la navbar s'en charge et affiche la progression). */
export const SYNC_REQUEST_EVENT = "moodle:sync-request";

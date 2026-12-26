/** Émis sur window à la fin de chaque synchronisation (manuelle ou automatique). */
export const SYNC_DONE_EVENT = "moodle:sync-done";

/** Émis par la synchronisation automatique ; detail : { pending, moodleReachable, ... }. */
export const SYNC_STATUS_EVENT = "moodle:sync-status";

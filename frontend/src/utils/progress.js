// Progression d'un cours, calculée comme le backend (services/completion.service.ts) :
// si Moodle suit l'achèvement dans le cours, seules les activités suivies comptent.

export const TRACKING = { NONE: 0, MANUAL: 1, AUTOMATIC: 2 };

/** Une entrée par activité (un module peut donner plusieurs lignes, ex. plusieurs fichiers) */
export function completionsFromSections(sections) {
  const map = new Map();
  for (const section of sections ?? []) {
    for (const item of section.items ?? []) {
      if (item.moduleId == null || map.has(item.moduleId)) continue;
      map.set(item.moduleId, {
        moduleId: item.moduleId,
        tracking: item.completion?.tracking ?? TRACKING.NONE,
        completed: Boolean(item.completion?.completed),
        pending: item.completion?.sync_status === "PENDING_PUSH",
      });
    }
  }
  return map;
}

/** { total, done, pending, tracked, percent } */
export function computeProgress(completions) {
  const all = [...completions.values()];
  const tracked = all.some((c) => c.tracking > TRACKING.NONE);
  const counted = tracked ? all.filter((c) => c.tracking > TRACKING.NONE) : all;
  const done = counted.filter((c) => c.completed).length;
  return {
    total: counted.length,
    done,
    pending: all.filter((c) => c.pending).length,
    tracked,
    percent: counted.length ? Math.round((done / counted.length) * 100) : 0,
  };
}

/**
 * Comment afficher la case d'une activité :
 * "manual" (cochable, envoyée à Moodle), "local" (cochable, gardée sur l'ordinateur),
 * "auto" (lecture seule) ou null (activité non suivie dans un cours suivi : rien).
 */
export function completionMode(completion, courseTracked) {
  const tracking = completion?.tracking ?? TRACKING.NONE;
  if (tracking === TRACKING.MANUAL) return "manual";
  if (tracking === TRACKING.AUTOMATIC) return "auto";
  return courseTracked ? null : "local";
}

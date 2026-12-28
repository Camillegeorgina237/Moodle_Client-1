// src/services/completion.service.ts
// Progression d'un cours : cases « Terminé » des activités.
import type { UserDb } from "../config/db.js";
import { HttpError } from "../utils/errors.js";

export const COMPLETION_TRACKING = { NONE: 0, MANUAL: 1, AUTOMATIC: 2 } as const;

export interface CompletionView {
  moduleId: number;
  tracking: number;
  completed: boolean;
  completedAt: number | null;
  /** Coché hors ligne, sera envoyé à Moodle à la prochaine synchro */
  pending: boolean;
}

export interface CourseProgress {
  courseId: number;
  total: number;
  done: number;
  /** true : le cours suit l'achèvement sur Moodle (sinon cases locales sur toutes les activités) */
  tracked: boolean;
}

/**
 * Coche ou décoche une activité. Achèvement manuel : envoyé à Moodle à la synchro.
 * Pas de suivi sur Moodle : gardé sur cet ordinateur. Automatique : refusé (Moodle décide).
 */
export const setModuleCompletion = async (prisma: UserDb, moduleId: number, completed: unknown): Promise<CompletionView> => {
  if (typeof completed !== "boolean") throw new HttpError(400, "completed doit valoir true ou false.");

  const module = await prisma.module.findUnique({ where: { id: moduleId }, include: { completion: true } });
  if (!module) throw new HttpError(404, "Activité introuvable.");

  const tracking = module.completion?.tracking ?? COMPLETION_TRACKING.NONE;
  if (tracking === COMPLETION_TRACKING.AUTOMATIC) {
    throw new HttpError(409, "Cette activité est validée automatiquement par Moodle.");
  }

  const data = {
    completed,
    completedAt: completed ? Math.floor(Date.now() / 1000) : null,
    sync_status: tracking === COMPLETION_TRACKING.MANUAL ? ("PENDING_PUSH" as const) : ("SYNCED" as const),
  };
  const saved = await prisma.moduleCompletion.upsert({
    where:  { moduleId },
    update: data,
    create: { moduleId, tracking, ...data },
  });
  return toView(saved);
};

export const toView = (c: {
  moduleId: number; tracking: number; completed: boolean; completedAt: number | null; sync_status: string;
}): CompletionView => ({
  moduleId:    c.moduleId,
  tracking:    c.tracking,
  completed:   c.completed,
  completedAt: c.completedAt,
  pending:     c.sync_status === "PENDING_PUSH",
});

/**
 * Avancement par cours. Si Moodle suit l'achèvement dans le cours, seules les activités
 * suivies comptent (comme sur Moodle) ; sinon toutes les activités visibles.
 */
export const getProgress = async (prisma: UserDb, courseId?: number): Promise<CourseProgress[]> => {
  const modules = await prisma.module.findMany({
    where:  { visible: true, ...(courseId !== undefined && { courseId }) },
    select: { courseId: true, completion: { select: { tracking: true, completed: true } } },
  });

  const byCourse = new Map<number, typeof modules>();
  for (const m of modules) byCourse.set(m.courseId, [...(byCourse.get(m.courseId) ?? []), m]);

  return [...byCourse.entries()].map(([id, list]) => {
    const tracked = list.some((m) => (m.completion?.tracking ?? 0) > 0);
    const counted = tracked ? list.filter((m) => (m.completion?.tracking ?? 0) > 0) : list;
    return {
      courseId: id,
      total:    counted.length,
      done:     counted.filter((m) => m.completion?.completed).length,
      tracked,
    };
  });
};

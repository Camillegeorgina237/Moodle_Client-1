// src/sync/pull/pullCompletion.ts
// Achèvement des activités de l'étudiant, lu sur Moodle (core_completion_get_activities_completion_status).
// Une case cochée hors ligne et pas encore envoyée (PENDING_PUSH) n'est pas écrasée : le CLIENT gagne.
import { moodleFetch } from "../../config/moodleApi.js";
import type { PullStep } from "../types.js";

interface MoodleCompletionStatus {
  cmid: number;
  state: number;          // 0 incomplet, 1 terminé, 2 réussi, 3 échoué
  timecompleted: number;
  tracking: number;       // 0 aucun, 1 manuel, 2 automatique
}

interface MoodleCompletionResponse {
  statuses?: MoodleCompletionStatus[];
}

/** Terminé au sens de Moodle : « terminé » ou « réussi » (pas « échoué ») */
const isDone = (state: number): boolean => state === 1 || state === 2;

export const pullCompletion: PullStep = async ({ prisma, token, emitter, role, moodleUserId }) => {
  emitter.emit("progress", { step: "PULL", entity: "completion", status: "start" });

  // Moodle ne suit que les étudiants
  if (role !== "STUDENT" || !moodleUserId) {
    emitter.emit("progress", { step: "PULL", entity: "completion", status: "done", pulled: 0 });
    return { pulled: 0, conflicts: 0 };
  }

  const enrollments = await prisma.courseEnrollment.findMany({ where: { syncEnabled: true } });
  let pulled = 0;
  let conflicts = 0;

  for (const enrollment of enrollments) {
    let statuses: MoodleCompletionStatus[];
    try {
      const { data } = await moodleFetch<MoodleCompletionResponse>(
        "core_completion_get_activities_completion_status",
        { courseid: enrollment.courseServerId, userid: moodleUserId },
        token,
      );
      statuses = data?.statuses ?? [];
    } catch {
      // Achèvement désactivé sur ce cours ou fonction absente du service : cases locales seulement
      continue;
    }

    const modules = await prisma.module.findMany({
      where: { server_id: { in: statuses.map((s) => s.cmid) } },
      select: { id: true, server_id: true, completion: true },
    });
    const byCmid = new Map(modules.map((m) => [m.server_id, m]));

    for (const status of statuses) {
      const module = byCmid.get(status.cmid);
      if (!module) continue;
      const local = module.completion;
      const completed = isDone(status.state);
      const completedAt = completed && status.timecompleted ? status.timecompleted : null;

      if (local?.sync_status === "PENDING_PUSH") {
        // Coché hors ligne : on garde le choix local, sauf si Moodle décide seul (automatique)
        if (status.tracking !== 2) {
          if (local.completed !== completed) conflicts++;
          if (local.tracking !== status.tracking) {
            await prisma.moduleCompletion.update({ where: { id: local.id }, data: { tracking: status.tracking } });
          }
          continue;
        }
      }

      const unchanged = local
        && local.tracking === status.tracking
        && local.completed === completed
        && local.sync_status === "SYNCED";
      if (unchanged) continue;

      await prisma.moduleCompletion.upsert({
        where:  { moduleId: module.id },
        update: { tracking: status.tracking, completed, completedAt, sync_status: "SYNCED" },
        create: { moduleId: module.id, tracking: status.tracking, completed, completedAt },
      });
      pulled++;
    }
  }

  emitter.emit("progress", { step: "PULL", entity: "completion", status: "done", pulled, conflicts });
  return { pulled, conflicts };
};

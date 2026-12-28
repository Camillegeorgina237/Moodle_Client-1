// src/sync/push/pushCompletion.ts
// Envoie à Moodle les cases « Terminé » cochées ou décochées hors ligne (achèvement manuel).
import { moodleFetch } from "../../config/moodleApi.js";
import type { PushStep } from "../types.js";
import { errorMessage } from "../../utils/errors.js";

export const pushCompletion: PushStep = async ({ prisma, token, emitter }) => {
  emitter.emit("progress", { step: "PUSH", entity: "completion", status: "start" });

  const pending = await prisma.moduleCompletion.findMany({
    where:   { sync_status: "PENDING_PUSH", tracking: 1 },
    include: { module: { select: { server_id: true } } },
  });

  let pushed = 0;
  for (const item of pending) {
    if (!item.module.server_id) continue;
    try {
      await moodleFetch(
        "core_completion_update_activity_completion_status_manually",
        { cmid: item.module.server_id, completed: item.completed ? 1 : 0 },
        token,
      );
      await prisma.moduleCompletion.update({ where: { id: item.id }, data: { sync_status: "SYNCED" } });
      pushed++;
    } catch (err) {
      emitter.emit("progress", { step: "PUSH_ERROR", entity: "completion", localId: item.id, error: errorMessage(err) });
    }
  }

  emitter.emit("progress", { step: "PUSH", entity: "completion", status: "done", pushed });
  return { pushed, conflicts: 0 };
};

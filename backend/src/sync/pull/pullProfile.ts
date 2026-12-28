// src/sync/pull/pullProfile.ts
import { moodleFetch } from "../../config/moodleApi.js";
import { diagnose, SyncCase } from "../diagnose.js";
import { resolveConflict } from "../resolve.js";
import type { PullStep } from "../types.js";
import type { MoodleSiteInfo } from "../../types/moodle.js";
import { resolveMoodleRole } from "../../services/moodleRole.service.js";
import { applyRole, mirrorToMaster } from "../../services/auth.service.js";

export const pullProfile: PullStep = async (ctx) => {
  const { prisma, token, userId, cursor, emitter } = ctx;
  emitter.emit("progress", { step: "PULL", entity: "profile", status: "start" });

  const { data: siteInfo, servertime } = await moodleFetch<MoodleSiteInfo>(
    "core_webservice_get_site_info",
    {},
    token
  );

  const local = await prisma.localUser.findFirst({ where: { id: userId } });
  if (!local) {
    emitter.emit("progress", { step: "PULL", entity: "profile", status: "done", pulled: 0 });
    return { pulled: 0, conflicts: 0 };
  }

  // Le rôle appartient au SERVEUR : il est recalculé à chaque synchro, quel que soit
  // le diagnostic (un conflit sur le nom ne doit pas bloquer une promotion/rétrogradation).
  // role === null → Moodle n'a pas pu être interrogé : on garde le rôle connu.
  const { role } = await resolveMoodleRole(ctx.token, siteInfo);
  if (role && role !== local.role) {
    await applyRole(prisma, local, role);
    ctx.role = role;
    emitter.emit("progress", { step: "PULL", entity: "profile", roleChanged: { from: local.role, to: role } });
  }

  let action = diagnose(local, servertime, cursor);
  let conflicts = 0;

  if (action === SyncCase.CONFLICT) {
    action = resolveConflict("profile"); // CLIENT gagne
    conflicts = 1;
    emitter.emit("progress", { step: "CONFLICT", entity: "profile", resolution: action });
  }

  let pulled = 0;

  if (action === SyncCase.PULL) {
    // Le nom ne vient de Moodle que s'il y a changé depuis la dernière synchro.
    // Ancien profil sans serverName : on compare au nom local (comportement d'avant).
    const lastServerName = local.serverName ?? local.name;
    const nameChangedOnMoodle = siteInfo.fullname !== lastServerName;
    const name = nameChangedOnMoodle ? siteInfo.fullname : local.name;

    const profileChanged =
      name !== local.name ||
      local.serverName !== siteInfo.fullname ||
      local.moodleUserId !== siteInfo.userid;

    if (profileChanged) {
      const updated = await prisma.localUser.update({
        where: { id: userId },
        data: {
          name,
          serverName:          siteInfo.fullname,
          moodleUserId:        siteInfo.userid,
          server_timemodified: servertime,
          sync_status:         "SYNCED",
          last_synced_at:      servertime,
        },
      });
      if (name !== local.name) {
        await mirrorToMaster(updated);
        pulled = 1;
      }
    }
  }

  emitter.emit("progress", { step: "PULL", entity: "profile", status: "done", pulled, conflicts });
  return { pulled, conflicts };
};
// src/sync/pull/pullCourseParticipants.ts
import { moodleFetch } from "../../config/moodleApi.js";
import type { PullStep } from "../types.js";
import type { MoodleEnrolledUser } from "../../types/moodle.js";
import { STAFF_ROLES } from "../../types/auth.js";
import { TEACHER_SHORTNAMES } from "../../services/moodleRole.service.js";

/** Rôle du participant dans le cours ; null si Moodle n'a pas donné ses rôles */
const courseRoleOf = (user: MoodleEnrolledUser): string | null => {
  if (!user.roles?.length) return null;
  return user.roles.some((r) => TEACHER_SHORTNAMES.has(r.shortname)) ? "TEACHER" : "STUDENT";
};

export const pullCourseParticipants: PullStep = async ({ prisma, token, emitter, role }) => {
  // Un étudiant voit les noms et photos (comme sur Moodle), pas les adresses email
  const keepEmails = (STAFF_ROLES as readonly string[]).includes(role);
  emitter.emit("progress", { step: "PULL", entity: "participants", status: "start" });

  const enrollments = await prisma.courseEnrollment.findMany({ where: { syncEnabled: true } });
  if (enrollments.length === 0) return { pulled: 0, conflicts: 0 };

  let pulled = 0;
  
  for (const enrollment of enrollments) {
    const localCourse = await prisma.course.findFirst({ where: { server_id: enrollment.courseServerId } });
    if (!localCourse) continue;

    try {
      const { data: users } = await moodleFetch<MoodleEnrolledUser[]>(
        "core_enrol_get_enrolled_users",
        { courseid: enrollment.courseServerId },
        token
      );

      if (!Array.isArray(users)) continue;

      for (const user of users) {
        // Upsert permet de mettre à jour le nom/photo s'ils ont changé sur Moodle
        await prisma.courseParticipant.upsert({
          where: {
            courseId_moodleUserId: {
              courseId: localCourse.id,
              moodleUserId: user.id
            }
          },
          update: {
            fullname: user.fullname,
            email: keepEmails ? user.email ?? null : null,
            profileImageUrl: user.profileimageurl ?? null,
            role: courseRoleOf(user),
          },
          create: {
            courseId: localCourse.id,
            moodleUserId: user.id,
            fullname: user.fullname,
            email: keepEmails ? user.email ?? null : null,
            profileImageUrl: user.profileimageurl ?? null,
            role: courseRoleOf(user),
          }
        });
        pulled++;
      }
    } catch {
      // Ignorer si l'utilisateur n'a pas les droits de voir les participants (ex: étudiant avec restrictions)
    }
  }

  emitter.emit("progress", { step: "PULL", entity: "participants", status: "done", pulled });
  return { pulled, conflicts: 0 };
};
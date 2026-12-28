import { useCallback, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { PATHS } from "@/router/paths";
import { useUserRole } from "@/hooks/useUserRole";
import { getAllAssignments, isStudentTodo } from "@/services/assignments.service";
import { SYNC_DONE_EVENT } from "@/config/events";
import {
  REMINDER_SETTINGS_EVENT, computeDueReminders, formatTimeLeft, loadReminderSettings,
  loadSentReminders, saveSentReminders, systemNotificationState,
} from "@/utils/reminders";

const CHECK_EVERY_MS = 60 * 1000;          // vérifie l'heure chaque minute (sans requête)
const REFRESH_EVERY_MS = 15 * 60 * 1000;   // recharge la liste des devoirs tous les quarts d'heure
const MAX_SEPARATE = 3;                    // au-delà, un seul rappel groupé

/**
 * Rappels d'échéance pour les étudiants : la veille et 2 h avant un devoir pas encore rendu.
 * - onglet visible : rappel dans l'application (toast) avec un bouton « Ouvrir » ;
 * - onglet en arrière-plan et notifications autorisées : notification du système.
 * Tout vient de la base locale : les rappels marchent hors ligne.
 */
export default function useDeadlineReminders() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isStudent, user } = useUserRole();
  const assignmentsRef = useRef(null);
  const moodleUserId = user?.moodleUserId;

  const deliver = useCallback((items) => {
    if (!items.length) return;
    const system = systemNotificationState() === "granted" && document.visibilityState === "hidden";

    const show = (title, body, to, tag) => {
      if (system) {
        try {
          const n = new window.Notification(title, { body, tag, icon: "/favicon.png" });
          n.onclick = () => { window.focus(); navigate(to); n.close(); };
          return;
        } catch {
          // Certains navigateurs refusent `new Notification` : on retombe sur le toast
        }
      }
      toast.warning(title, {
        description: body,
        duration: 12000,
        action: { label: t("reminders.open"), onClick: () => navigate(to) },
      });
    };

    if (items.length > MAX_SEPARATE) {
      const soonest = items[0];
      show(
        t("reminders.groupTitle", { count: items.length }),
        t("reminders.groupBody", { name: soonest.assignment.name, when: formatTimeLeft(soonest.secondsLeft, t) }),
        PATHS.app.assignment,
        "reminders-group",
      );
      return;
    }
    for (const { assignment, secondsLeft } of items) {
      show(
        t("reminders.title", { name: assignment.name }),
        [t("reminders.due", { when: formatTimeLeft(secondsLeft, t) }), assignment.course?.title]
          .filter(Boolean).join(" · "),
        PATHS.app.assignmentDetail(assignment.id),
        `reminder-${assignment.id}`,
      );
    }
  }, [navigate, t]);

  const check = useCallback(() => {
    const assignments = assignmentsRef.current;
    if (!assignments) return;
    const nowSec = Date.now() / 1000;
    const { reminders, sent } = computeDueReminders(assignments, {
      nowSec,
      settings: loadReminderSettings(),
      sent: loadSentReminders(),
      isTodo: isStudentTodo,
    });
    saveSentReminders(sent, nowSec);
    deliver(reminders);
  }, [deliver]);

  const refresh = useCallback(async () => {
    if (!loadReminderSettings().enabled) return;
    try {
      assignmentsRef.current = await getAllAssignments({ moodleUserId });
      check();
    } catch {
      // Backend injoignable : on garde la dernière liste connue
    }
  }, [moodleUserId, check]);

  useEffect(() => {
    if (!isStudent) return undefined;
    refresh();
    const tick = setInterval(check, CHECK_EVERY_MS);
    const reload = setInterval(refresh, REFRESH_EVERY_MS);
    const onVisible = () => { if (document.visibilityState === "visible") check(); };
    window.addEventListener(SYNC_DONE_EVENT, refresh);
    window.addEventListener(REMINDER_SETTINGS_EVENT, refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(tick);
      clearInterval(reload);
      window.removeEventListener(SYNC_DONE_EVENT, refresh);
      window.removeEventListener(REMINDER_SETTINGS_EVENT, refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [isStudent, refresh, check]);
}

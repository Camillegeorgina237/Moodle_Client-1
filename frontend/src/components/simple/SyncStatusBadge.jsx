import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Cloud, CloudOff } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { getSyncLogs } from "@/services/sync.service";
import { SYNC_DONE_EVENT, SYNC_STATUS_EVENT } from "@/config/events";

/** « il y a 5 min », « hier », dans la langue de l'interface. */
function relativeTime(date, now, locale) {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" });
  const minutes = Math.round((date.getTime() - now) / 60000);
  if (Math.abs(minutes) < 60) return rtf.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return rtf.format(hours, "hour");
  return rtf.format(Math.round(hours / 24), "day");
}

/**
 * État de la connexion à Moodle et date de la dernière synchronisation réussie.
 * L'état est écrit en toutes lettres : la couleur ne porte pas seule l'information.
 */
export default function SyncStatusBadge({ className = "", full = false }) {
  const { t, i18n } = useTranslation();
  const { isMoodleOnline } = useAuth();
  const [lastSync, setLastSync] = useState(null);
  const [pending, setPending] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      const logs = await getSyncLogs().catch(() => []);
      if (cancelled) return;
      const last = logs.find((log) => log.status === "SUCCESS");
      setLastSync(last ? new Date(last.finishedAt ?? last.startedAt) : null);
      setNow(Date.now());
    };
    refresh();
    const timer = setInterval(() => setNow(Date.now()), 60000);
    const onStatus = (e) => setPending(e.detail?.pending ?? 0);
    window.addEventListener(SYNC_DONE_EVENT, refresh);
    window.addEventListener(SYNC_STATUS_EVENT, onStatus);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener(SYNC_DONE_EVENT, refresh);
      window.removeEventListener(SYNC_STATUS_EVENT, onStatus);
    };
  }, []);

  const locale = i18n.language?.startsWith("fr") ? "fr-FR" : "en-US";
  const state = isMoodleOnline ? t("common.online") : t("common.offline");
  const syncText = pending > 0
    ? t("nav.pending", { count: pending })
    : lastSync
    ? t("nav.lastSync", { when: relativeTime(lastSync, now, locale) })
    : t("nav.neverSynced");
  const Icon = isMoodleOnline ? Cloud : CloudOff;

  return (
    <div
      role="status"
      title={`${state}. ${syncText}${lastSync ? ` (${lastSync.toLocaleString(locale)})` : ""}`}
      className={`items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
        isMoodleOnline
          ? "border-success/30 bg-success/10 text-success"
          : "border-warning/40 bg-warning/10 text-warning"
      } ${className}`}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="font-semibold">{state}</span>
      <span className={full ? "text-foreground" : "hidden xl:inline text-foreground"}>{syncText}</span>
    </div>
  );
}

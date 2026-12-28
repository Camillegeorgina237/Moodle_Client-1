import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { CalendarPlus, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import apiClient from "@/client/apiClient";
import { ENDPOINTS } from "@/config/endpoints";
import { useAuth } from "@/hooks/useAuth";
import { getAllAssignments, isStudentTodo } from "@/services/assignments.service";
import { buildCalendar, downloadTextFile, selectDeadlines } from "@/utils/ics";

const nowSec = () => Math.floor(Date.now() / 1000);

function Option({ id, label, hint, checked, onChange }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <Label htmlFor={id} className="text-sm font-medium">{label}</Label>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

/** Contenu de la fenêtre : monté à chaque ouverture, donc données fraîches */
function ExportPanel({ onDone }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [data, setData] = useState(null); // { assignments, events }
  const [includeSubmitted, setIncludeSubmitted] = useState(false);
  const [includeEvents, setIncludeEvents] = useState(true);
  const [alarms, setAlarms] = useState(true);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      getAllAssignments({ moodleUserId: user?.moodleUserId }),
      apiClient.get(ENDPOINTS.events.root),
    ]).then(([assignments, events]) => {
      if (cancelled) return;
      setData({
        assignments: assignments.status === "fulfilled" ? assignments.value ?? [] : [],
        events: events.status === "fulfilled" ? events.value?.events ?? [] : [],
      });
    });
    return () => { cancelled = true; };
  }, [user?.moodleUserId]);

  const deadlines = useMemo(
    () => (data ? selectDeadlines({ ...data, nowSec: nowSec(), includeSubmitted, includeEvents, isTodo: isStudentTodo }) : []),
    [data, includeSubmitted, includeEvents],
  );
  const counts = useMemo(() => ({
    assignments: deadlines.filter((d) => d.kind === "assignment").length,
    events: deadlines.filter((d) => d.kind === "event").length,
  }), [deadlines]);

  const handleDownload = () => {
    const ics = buildCalendar(deadlines, { nowSec: nowSec(), alarms, calendarName: t("calendarExport.calendarName") });
    downloadTextFile(ics, "echeances-moodle.ics");
    toast.success(t("calendarExport.downloaded", { count: deadlines.length }));
    onDone();
  };

  return (
    <>
      <div className="space-y-4 py-2">
        <Option
          id="ics-submitted"
          label={t("calendarExport.includeSubmitted")}
          checked={includeSubmitted}
          onChange={setIncludeSubmitted}
        />
        <Option
          id="ics-events"
          label={t("calendarExport.includeEvents")}
          hint={t("calendarExport.includeEventsHint")}
          checked={includeEvents}
          onChange={setIncludeEvents}
        />
        <Option
          id="ics-alarms"
          label={t("calendarExport.alarms")}
          hint={t("calendarExport.alarmsHint")}
          checked={alarms}
          onChange={setAlarms}
        />

        <div className="rounded-lg bg-muted/60 px-3 py-2.5 text-sm" aria-live="polite">
          {!data ? (
            <span className="inline-flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> {t("common.loading")}
            </span>
          ) : deadlines.length === 0 ? (
            <span className="text-muted-foreground">{t("calendarExport.nothing")}</span>
          ) : (
            <span>
              {t("calendarExport.summaryAssignments", { count: counts.assignments })}
              {includeEvents && counts.events > 0 && ` · ${t("calendarExport.summaryEvents", { count: counts.events })}`}
            </span>
          )}
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">{t("calendarExport.howTo")}</p>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onDone}>{t("common.cancel")}</Button>
        <Button onClick={handleDownload} disabled={!data || deadlines.length === 0} className="gap-2">
          <Download className="h-4 w-4" /> {t("calendarExport.download")}
        </Button>
      </DialogFooter>
    </>
  );
}

/** Bouton + fenêtre « Ajouter à mon calendrier » (export .ics des échéances) */
export default function CalendarExportDialog({ trigger }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <>
      {trigger ? trigger(() => setOpen(true)) : (
        <Button variant="outline" onClick={() => setOpen(true)} className="gap-2">
          <CalendarPlus className="h-4 w-4" /> {t("calendarExport.button")}
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("calendarExport.title")}</DialogTitle>
            <DialogDescription>{t("calendarExport.description")}</DialogDescription>
          </DialogHeader>
          {open && <ExportPanel onDone={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { FileText, PlayCircle, File, X } from "lucide-react";
import { toast } from "sonner";
import { useOpenFile } from "@/hooks/useOpenFile";
import { forgetReading, getRecentReadings } from "@/services/reading.service";
import { fileKind, readingLabel, readingPercent } from "@/utils/reading";
import { describeError } from "@/utils/errors";

const ICONS = { pdf: FileText, video: PlayCircle, other: File };

/** Tableau de bord : derniers fichiers ouverts, pour reprendre là où l'on s'était arrêté */
export default function ResumeStrip() {
  const { t, i18n } = useTranslation();
  const openFile = useOpenFile();
  const [items, setItems] = useState([]);

  useEffect(() => {
    let cancelled = false;
    getRecentReadings(6)
      .then((recent) => { if (!cancelled) setItems(recent); })
      .catch(() => {}); // bloc secondaire : rien à afficher si le backend ne répond pas
    return () => { cancelled = true; };
  }, []);

  if (items.length === 0) return null;

  const open = (item) =>
    openFile({ id: item.fileId, filename: item.filename, mimeType: item.mimeType }).catch((e) =>
      toast.error(t("resume.openError"), { description: describeError(e).reason }),
    );

  const forget = (item) => {
    setItems((list) => list.filter((i) => i.fileId !== item.fileId));
    forgetReading(item.fileId).catch(() => {});
  };

  const dateFmt = new Intl.DateTimeFormat(i18n.language, { day: "numeric", month: "short" });

  return (
    <section aria-labelledby="resume-title" className="mb-6 sm:mb-8">
      <h2 id="resume-title" className="mb-3 text-lg font-semibold text-foreground">{t("resume.title")}</h2>
      <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3">
        {items.map((item) => {
          const kind = fileKind(item);
          const Icon = ICONS[kind];
          const label = readingLabel(kind, item.position, item.total)
            ?? t("resume.openedOn", { date: dateFmt.format(new Date(item.lastOpenedAt)) });
          const percent = readingPercent(item.position, item.total);
          return (
            <li key={item.fileId} className="group relative w-[78vw] max-w-xs shrink-0 snap-start sm:w-auto sm:max-w-none">
              <button
                type="button"
                onClick={() => open(item)}
                className="flex h-full w-full items-start gap-3 rounded-xl border border-border bg-card p-3.5 pr-9 text-left shadow-sm transition-colors hover:border-primary/40 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${kind === "video" ? "bg-sky-500/10 text-sky-600 dark:text-sky-400" : "bg-primary/10 text-primary"}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{item.filename}</span>
                  {item.courseTitle && <span className="block truncate text-xs text-muted-foreground">{item.courseTitle}</span>}
                  <span className="mt-1.5 block text-xs tabular-nums text-muted-foreground">{label}</span>
                  {percent != null && (
                    <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
                    </span>
                  )}
                </span>
              </button>
              <button
                type="button"
                onClick={() => forget(item)}
                aria-label={t("resume.forget", { name: item.filename })}
                title={t("resume.forgetShort")}
                className="absolute right-2 top-2 rounded-md p-1 text-muted-foreground opacity-100 transition-opacity hover:bg-muted hover:text-foreground focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

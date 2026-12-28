import { CloudUpload, Trophy } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

/** Avancement de l'étudiant dans le cours, en haut du contenu */
export default function CourseProgressCard({ progress }) {
  if (!progress || progress.total === 0) return null;
  const { done, total, percent, pending, tracked } = progress;
  const finished = done === total;

  return (
    <Card className="border border-border shadow-none rounded-xl py-0 gap-0">
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm font-semibold text-foreground">
            {finished ? (
              <span className="inline-flex items-center gap-1.5 text-success">
                <Trophy className="h-4 w-4" /> Cours terminé
              </span>
            ) : (
              "Ma progression"
            )}
          </p>
          <p className="text-sm tabular-nums text-muted-foreground">
            <strong className="text-foreground">{done}</strong> / {total} activités · {percent} %
          </p>
        </div>
        <div
          role="progressbar"
          aria-label="Progression du cours"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="mt-3 h-2 overflow-hidden rounded-full bg-muted"
        >
          <div
            className={`h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none ${finished ? "bg-success" : "bg-primary"}`}
            style={{ width: `${percent}%` }}
          />
        </div>
        {(pending > 0 || !tracked) && (
          <p className="mt-2.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            {pending > 0 ? (
              <>
                <CloudUpload className="h-3.5 w-3.5" />
                {pending === 1 ? "1 changement sera envoyé" : `${pending} changements seront envoyés`} à Moodle à la prochaine synchronisation.
              </>
            ) : (
              "Moodle ne suit pas l'achèvement dans ce cours : vos cases restent sur cet ordinateur."
            )}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

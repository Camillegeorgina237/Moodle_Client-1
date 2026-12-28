import { Check, CircleCheck, CircleDashed } from "lucide-react";
import { cn } from "@/lib/utils";
import { completionMode } from "@/utils/progress";
import { useCourseCompletion } from "./courseCompletion";

/**
 * Case « Terminé » d'une activité (étudiant).
 * Manuel ou local : bouton à bascule. Automatique : état affiché, Moodle décide.
 */
export function CompletionToggle({ item }) {
  const ctx = useCourseCompletion();
  if (!ctx?.enabled || item.moduleId == null) return null;

  const completion = ctx.completions.get(item.moduleId);
  const mode = completionMode(completion, ctx.tracked);
  if (!mode) return null;
  const done = Boolean(completion?.completed);

  if (mode === "auto") {
    return (
      <span
        title="Validée automatiquement par Moodle (par exemple quand le devoir est rendu)"
        className={cn(
          "inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium",
          done ? "text-success" : "text-muted-foreground",
        )}
      >
        {done ? <CircleCheck className="h-4 w-4" /> : <CircleDashed className="h-4 w-4" />}
        <span className="hidden sm:inline">{done ? "Terminé" : "Pas encore validé"}</span>
      </span>
    );
  }

  const label = done ? "Terminé" : "Marquer comme terminé";
  return (
    <button
      type="button"
      aria-pressed={done}
      aria-label={`${label} : ${item.nom}`}
      title={
        mode === "local"
          ? "Gardé sur cet ordinateur (Moodle ne suit pas ce cours)"
          : completion?.pending
            ? "Sera envoyé à Moodle à la prochaine synchronisation"
            : undefined
      }
      onClick={(e) => { e.stopPropagation(); ctx.toggle(item.moduleId); }}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-semibold outline-none transition-colors",
        "focus-visible:ring-[3px] focus-visible:ring-ring/40",
        done
          ? "border-success/30 bg-success/15 text-success hover:bg-success/20"
          : "border-border bg-card text-muted-foreground hover:border-success/40 hover:text-success",
      )}
    >
      <span
        className={cn(
          "flex h-4 w-4 items-center justify-center rounded-full border transition-colors",
          done ? "border-success bg-success text-white" : "border-current",
        )}
      >
        {done && <Check className="h-3 w-3 animate-in zoom-in-50 duration-200" strokeWidth={3} />}
      </span>
      <span className="hidden sm:inline">{done ? "Terminé" : "Terminé ?"}</span>
    </button>
  );
}

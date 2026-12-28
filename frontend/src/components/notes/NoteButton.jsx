import { useTranslation } from "react-i18next";
import { NotebookPen, StickyNote } from "lucide-react";
import { useCourseNotes } from "@/components/notes/courseNotes";

/** Bouton « note » d'un élément de cours : discret sans note, orange quand il y en a une. */
export function NoteButton({ item }) {
  const { t } = useTranslation();
  const { byModule, openNote } = useCourseNotes();
  if (!item.moduleId || !openNote) return null;
  const note = byModule.get(item.moduleId);

  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); openNote(item); }}
      aria-label={note ? t("notes.open", { name: item.nom }) : t("notes.add", { name: item.nom })}
      title={note ? t("notes.openShort") : t("notes.addShort")}
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
        note
          ? "bg-primary/15 text-primary hover:bg-primary/25"
          : "text-muted-foreground hover:bg-muted hover:text-foreground sm:opacity-60 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
      }`}
    >
      {note ? <StickyNote className="h-4 w-4" aria-hidden /> : <NotebookPen className="h-4 w-4" aria-hidden />}
    </button>
  );
}

/** Aperçu de la note sous le nom de l'élément (cliquable). */
export function NotePreview({ item }) {
  const { byModule, openNote } = useCourseNotes();
  const note = item.moduleId ? byModule.get(item.moduleId) : null;
  if (!note || !openNote) return null;
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); openNote(item); }}
      className="mt-1.5 flex max-w-full items-start gap-1.5 rounded-md border-l-2 border-primary/60 bg-primary/5 px-2 py-1 text-left text-xs text-foreground/80 hover:bg-primary/10"
    >
      <span className="line-clamp-2 whitespace-pre-line">{note.content}</span>
    </button>
  );
}

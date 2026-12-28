// src/services/note.service.ts
// Notes personnelles sur les ressources d'un cours. Elles restent dans la base chiffrée
// du profil : aucune n'est envoyée à Moodle.
import type { UserDb } from "../config/db.js";
import { HttpError } from "../utils/errors.js";

export const NOTE_MAX_LENGTH = 20_000;

export interface NoteView {
  id: number;
  moduleId: number | null;
  content: string;
  moduleName: string;
  modType: string | null;
  courseId: number | null;
  courseTitle: string | null;
  /** La ressource n'existe plus sur Moodle : la note est gardée quand même */
  orphan: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const include = {
  module: { select: { name: true, modType: true, courseId: true, course: { select: { title: true } } } },
} as const;

type NoteRow = Awaited<ReturnType<UserDb["personalNote"]["findFirstOrThrow"]>> & {
  module: { name: string; modType: string; courseId: number; course: { title: string } } | null;
};

// Le nom actuel de la ressource s'il existe encore, sinon celui recopié à l'écriture
const toView = (n: NoteRow): NoteView => ({
  id: n.id,
  moduleId: n.moduleId,
  content: n.content,
  moduleName: n.module?.name ?? n.moduleName,
  modType: n.module?.modType ?? null,
  courseId: n.module?.courseId ?? null,
  courseTitle: n.module?.course.title ?? n.courseTitle,
  orphan: !n.module,
  createdAt: n.createdAt,
  updatedAt: n.updatedAt,
});

/** Toutes les notes (ou celles d'un cours), la plus récente d'abord. */
export const listNotes = async (prisma: UserDb, courseId?: number): Promise<NoteView[]> => {
  const notes = await prisma.personalNote.findMany({
    where: courseId ? { module: { courseId } } : undefined,
    include,
    orderBy: { updatedAt: "desc" },
  });
  return notes.map(toView);
};

/**
 * Écrit la note d'une ressource. Un texte vide la supprime (renvoie null) :
 * effacer tout le texte suffit, pas besoin d'un bouton à part.
 */
export const saveModuleNote = async (prisma: UserDb, moduleId: number, content: unknown): Promise<NoteView | null> => {
  if (typeof content !== "string") throw new HttpError(400, "Le texte de la note est obligatoire.");
  if (content.length > NOTE_MAX_LENGTH) {
    throw new HttpError(413, `La note est trop longue (${NOTE_MAX_LENGTH} caractères au maximum).`);
  }

  const module = await prisma.module.findUnique({
    where: { id: moduleId },
    select: { name: true, course: { select: { title: true } } },
  });
  if (!module) throw new HttpError(404, "Ressource introuvable.");

  if (!content.trim()) {
    await prisma.personalNote.deleteMany({ where: { moduleId } });
    return null;
  }

  const snapshot = { moduleName: module.name, courseTitle: module.course.title };
  const note = await prisma.personalNote.upsert({
    where: { moduleId },
    create: { moduleId, content, ...snapshot },
    update: { content, ...snapshot },
    include,
  });
  return toView(note);
};

/** Supprime une note (y compris celle d'une ressource retirée de Moodle). */
export const deleteNote = async (prisma: UserDb, noteId: number): Promise<void> => {
  const { count } = await prisma.personalNote.deleteMany({ where: { id: noteId } });
  if (!count) throw new HttpError(404, "Note introuvable.");
};

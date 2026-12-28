// src/services/reading.service.ts
// « Reprendre là où on s'était arrêté » : position de lecture par fichier, et fichiers récents.
import type { UserDb } from "../config/db.js";
import { HttpError } from "../utils/errors.js";
import { courseIdOf } from "./file.service.js";

const fileInclude = {
  fileResource:   { select: { module: { select: { courseId: true } } } },
  folderResource: { select: { module: { select: { courseId: true } } } },
  assignment:     { select: { courseId: true } },
  submission:     { select: { assignment: { select: { courseId: true } } } },
} as const;

export interface ReadingView {
  fileId: number;
  filename: string;
  mimeType: string | null;
  fileSize: number | null;
  /** Le fichier est sur l'ordinateur (lisible hors ligne) */
  downloaded: boolean;
  courseId: number | null;
  courseTitle: string | null;
  position: number | null;
  total: number | null;
  lastOpenedAt: Date | null;
}

type FileWithRelations = Awaited<ReturnType<typeof loadFile>>;

const loadFile = (prisma: UserDb, fileId: number) =>
  prisma.localFile.findUnique({ where: { id: fileId }, include: { ...fileInclude, reading: true } });

const courseTitles = async (prisma: UserDb, ids: (number | null)[]) => {
  const unique = [...new Set(ids.filter((id): id is number => id !== null))];
  if (!unique.length) return new Map<number, string>();
  const courses = await prisma.course.findMany({ where: { id: { in: unique } }, select: { id: true, title: true } });
  return new Map(courses.map((c) => [c.id, c.title]));
};

const toView = (file: NonNullable<FileWithRelations>, titles: Map<number, string>): ReadingView => {
  const courseId = courseIdOf(file);
  return {
    fileId:       file.id,
    filename:     file.filename,
    mimeType:     file.mimeType,
    fileSize:     file.fileSize,
    downloaded:   Boolean(file.localPath),
    courseId,
    courseTitle:  courseId !== null ? titles.get(courseId) ?? null : null,
    position:     file.reading?.position ?? null,
    total:        file.reading?.total ?? null,
    lastOpenedAt: file.reading?.lastOpenedAt ?? null,
  };
};

/** Fichier et position enregistrée (position null : jamais ouvert dans le lecteur) */
export const getReading = async (prisma: UserDb, fileId: number): Promise<ReadingView> => {
  const file = await loadFile(prisma, fileId);
  if (!file) throw new HttpError(404, "Fichier introuvable.");
  return toView(file, await courseTitles(prisma, [courseIdOf(file)]));
};

const isPosition = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

/** Enregistre où l'on s'est arrêté (et que le fichier vient d'être ouvert) */
export const saveReading = async (
  prisma: UserDb,
  fileId: number,
  { position, total }: { position?: unknown; total?: unknown },
): Promise<ReadingView> => {
  if (position !== undefined && !isPosition(position)) throw new HttpError(400, "position doit être un nombre positif.");
  if (total !== undefined && total !== null && !(isPosition(total) && total > 0)) {
    throw new HttpError(400, "total doit être un nombre strictement positif.");
  }
  const exists = await prisma.localFile.count({ where: { id: fileId } });
  if (!exists) throw new HttpError(404, "Fichier introuvable.");

  const data = {
    ...(position !== undefined && { position: position as number }),
    ...(total !== undefined && { total: total as number | null }),
    lastOpenedAt: new Date(),
  };
  await prisma.readingProgress.upsert({
    where:  { fileId },
    update: data,
    create: { fileId, ...data },
  });
  return getReading(prisma, fileId);
};

/** Fichiers ouverts récemment, le plus récent d'abord */
export const listRecent = async (prisma: UserDb, limit = 6): Promise<ReadingView[]> => {
  const readings = await prisma.readingProgress.findMany({
    orderBy: { lastOpenedAt: "desc" },
    take:    Math.min(Math.max(limit, 1), 20),
    include: { file: { include: { ...fileInclude, reading: true } } },
  });
  const titles = await courseTitles(prisma, readings.map((r) => courseIdOf(r.file)));
  return readings.map((r) => toView(r.file, titles));
};

/** Retire un fichier de la liste « Reprendre » (et oublie la position) */
export const forgetReading = async (prisma: UserDb, fileId: number): Promise<void> => {
  await prisma.readingProgress.deleteMany({ where: { fileId } });
};

// src/services/file.service.ts
import fs from "fs";
import path from "path";
import { Readable } from "stream";
import { getUserMediaDir, getUserSubmissionsDir } from "../utils/storage.js";
import { writeMediaStream } from "../utils/mediaCrypto.js";
import type { ReadableStream as NodeReadableStream } from "stream/web";
import { HttpError, errorMessage } from "../utils/errors.js";
import { env } from "../config/env.js";
import { isOnMoodleSite, rebaseMoodleFileUrl } from "../utils/moodleUrl.js";
import type { UserDb } from "../config/db.js";
import type { LocalFile } from "../../prisma/user/generated/index.js";

/**
 * Fichier enrichi avec sa disponibilité hors ligne.
 * Si isDownloaded est true, localPath est garanti non nul.
 */
export type FileWithLocalStatus<F> =
  | (Omit<F, "localPath"> & { isDownloaded: true; localPath: string })
  | (Omit<F, "localPath"> & { isDownloaded: false; localPath: string | null });

export interface DownloadResult {
  file: FileWithLocalStatus<LocalFile>;
  wasAlreadyDownloaded: boolean;
}

export const checkFileLocalStatus = <F extends { localPath: string | null }>(
  file: F,
  userEmail: string
): FileWithLocalStatus<F> => {
  if (!file.localPath) {
    return { ...file, isDownloaded: false, localPath: file.localPath };
  }

  // Astuce : getUserMediaDir pointe sur "data/media/email/"
  // Si localPath vaut "submissions/mon_fichier.pdf", path.join va 
  // naturellement résoudre vers "data/media/email/submissions/mon_fichier.pdf".
  // Donc cette fonction marche nativement pour les deux cas !
  const baseDir = getUserMediaDir(userEmail);
  const fullPath = path.join(baseDir, file.localPath);
  const exists = fs.existsSync(fullPath);

  return exists
    ? { ...file, isDownloaded: true, localPath: file.localPath }
    : { ...file, isDownloaded: false, localPath: null };
};

export const downloadSingleFile = async (
  prisma: UserDb,
  fileId: number,
  userEmail: string,
  moodleToken: string | null
): Promise<DownloadResult> => {
  const file = await prisma.localFile.findUnique({ where: { id: fileId } });
  if (!file) {
    throw new HttpError(404, "File not found in local database metadata");
  }

  const baseDir = getUserMediaDir(userEmail);
  const safeName = file.filename.replace(/[^a-zA-Z0-9.-]/g, "_");
  
  // ─── L'INTELLIGENCE DU ROUTAGE EST ICI ───────────────────────
  let relativePath = "";
  
  if (file.submissionId) {
    // S'assurer que le dossier submissions existe (au cas où c'est un nouvel appareil)
    getUserSubmissionsDir(userEmail);
    // On force le chemin relatif dans le sous-dossier
    relativePath = path.join("submissions", `sub_${file.submissionId}_${file.id}_${safeName}`).replace(/\\/g, "/");
  } else {
    // Fichier classique du prof (cours)
    relativePath = `file_${file.id}_${safeName}`;
  }
  // ─────────────────────────────────────────────────────────────

  const fullPath = path.join(baseDir, relativePath);

  // GESTION DU DOUBLON : Si le fichier existe physiquement, on renvoie un statut spécifique
  if (fs.existsSync(fullPath)) {
    if (file.localPath !== relativePath) {
      await prisma.localFile.update({ where: { id: fileId }, data: { localPath: relativePath } });
    }
    return { 
      file: checkFileLocalStatus({ ...file, localPath: relativePath }, userEmail), 
      wasAlreadyDownloaded: true 
    };
  }

  if (!moodleToken) {
    throw new HttpError(401, "Token Moodle manquant. Impossible de télécharger.");
  }

  // Utilisation de votre excellente correction avec l'objet URL
  if (!file.moodleUrl) {
    throw new HttpError(404, "Ce fichier n'a pas d'URL Moodle : téléchargement impossible.");
  }

  // L'adresse de Moodle a pu changer depuis la synchronisation : on garde celle du .env
  const urlObj = new URL(rebaseMoodleFileUrl(file.moodleUrl, env.MOODLE_URL));
  urlObj.searchParams.delete('forcedownload');
  // Le token donne accès au compte : il ne part jamais vers un autre serveur
  if (isOnMoodleSite(urlObj, env.MOODLE_URL)) urlObj.searchParams.append('token', moodleToken);
  const authenticatedUrl = urlObj.toString();

  try {
    const response = await fetch(authenticatedUrl);
    if (!response.ok) {
      throw new HttpError(502, `Erreur serveur Moodle (HTTP ${response.status})`);
    }

    if (!response.body) {
      throw new HttpError(502, "Réponse vide du serveur Moodle");
    }

    // Chiffré au fil du téléchargement (AES-256-GCM, clé du profil), écrit via un .tmp.
    // Le ReadableStream de fetch (DOM) et celui de node:stream/web sont identiques à l'exécution
    await writeMediaStream(userEmail, fullPath, Readable.fromWeb(response.body as NodeReadableStream));

    const updatedFile = await prisma.localFile.update({
      where: { id: fileId },
      data: { localPath: relativePath },
    });

    return { 
      file: checkFileLocalStatus(updatedFile, userEmail), 
      wasAlreadyDownloaded: false 
    };
  } catch (error) {
    if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath); 
    // Le détail (chemin du serveur, requête Prisma) reste dans le journal
    if (!(error instanceof HttpError)) console.error(`[FILES] Cannot download file ${fileId}: ${errorMessage(error)}`);
    const reason = error instanceof HttpError ? error.message : "Moodle injoignable ou fichier impossible à enregistrer";
    throw new HttpError(502, `Échec du téléchargement : ${reason}`);
  }
};
// ─── Stockage hors ligne : place utilisée et ménage ─────────────────────────

/**
 * Un fichier téléchargé peut être retiré du disque seulement s'il peut être
 * retéléchargé plus tard : il vient de Moodle (moodleUrl) et ce n'est pas un
 * fichier rendu par l'utilisateur dans un devoir (submissionId), ni un envoi
 * local pas encore parti vers Moodle.
 */
const isRemovable = (file: Pick<LocalFile, "submissionId" | "moodleUrl" | "sync_status">): boolean =>
  !file.submissionId && Boolean(file.moodleUrl) && file.sync_status === "SYNCED";

/** Taille réelle sur le disque (fichier chiffré), 0 s'il a disparu */
const sizeOnDisk = (baseDir: string, localPath: string): number => {
  try {
    return fs.statSync(path.join(baseDir, localPath)).size;
  } catch {
    return 0;
  }
};

export const courseIdOf = (file: {
  fileResource: { module: { courseId: number } | null } | null;
  folderResource: { module: { courseId: number } | null } | null;
  assignment: { courseId: number } | null;
  submission: { assignment: { courseId: number } } | null;
}): number | null =>
  file.fileResource?.module?.courseId ??
  file.folderResource?.module?.courseId ??
  file.assignment?.courseId ??
  file.submission?.assignment.courseId ??
  null;

export interface CourseStorage {
  courseId: number | null;
  title: string | null;
  shortName: string | null;
  files: number;
  bytes: number;
  /** Fichiers qu'on peut retirer (les autres sont protégés) */
  removableFiles: number;
  removableBytes: number;
}

export interface StorageUsage {
  totalBytes: number;
  totalFiles: number;
  removableBytes: number;
  courses: CourseStorage[];
}

/** Place occupée par les fichiers téléchargés, regroupée par cours (plus gros d'abord). */
export const getStorageUsage = async (prisma: UserDb, userEmail: string): Promise<StorageUsage> => {
  const baseDir = getUserMediaDir(userEmail);
  const files = await prisma.localFile.findMany({
    where: { localPath: { not: null } },
    include: {
      fileResource: { select: { module: { select: { courseId: true } } } },
      folderResource: { select: { module: { select: { courseId: true } } } },
      assignment: { select: { courseId: true } },
      submission: { select: { assignment: { select: { courseId: true } } } },
    },
  });

  const byCourse = new Map<number | null, CourseStorage>();
  for (const file of files) {
    if (!file.localPath) continue;
    const bytes = sizeOnDisk(baseDir, file.localPath);
    if (!bytes && !fs.existsSync(path.join(baseDir, file.localPath))) continue; // métadonnée orpheline
    const courseId = courseIdOf(file);
    const entry = byCourse.get(courseId) ?? {
      courseId, title: null, shortName: null, files: 0, bytes: 0, removableFiles: 0, removableBytes: 0,
    };
    entry.files += 1;
    entry.bytes += bytes;
    if (isRemovable(file)) {
      entry.removableFiles += 1;
      entry.removableBytes += bytes;
    }
    byCourse.set(courseId, entry);
  }

  const ids = [...byCourse.keys()].filter((id): id is number => id !== null);
  const courses = ids.length
    ? await prisma.course.findMany({ where: { id: { in: ids } }, select: { id: true, title: true, shortName: true } })
    : [];
  for (const c of courses) {
    const entry = byCourse.get(c.id);
    if (entry) Object.assign(entry, { title: c.title, shortName: c.shortName });
  }

  const list = [...byCourse.values()].sort((a, b) => b.bytes - a.bytes);
  return {
    totalBytes: list.reduce((s, c) => s + c.bytes, 0),
    totalFiles: list.reduce((s, c) => s + c.files, 0),
    removableBytes: list.reduce((s, c) => s + c.removableBytes, 0),
    courses: list,
  };
};

/** Supprime la copie locale (le fichier reste listé, « sur Moodle »). Renvoie les octets libérés. */
const deleteLocalCopy = async (prisma: UserDb, baseDir: string, file: LocalFile): Promise<number> => {
  if (!file.localPath) return 0;
  const fullPath = path.join(baseDir, file.localPath);
  const bytes = sizeOnDisk(baseDir, file.localPath);
  fs.rmSync(fullPath, { force: true });
  await prisma.localFile.update({ where: { id: file.id }, data: { localPath: null } });
  return bytes;
};

/** Retire un fichier du hors ligne. 404 s'il n'existe pas, 409 s'il est protégé. */
export const removeLocalFile = async (prisma: UserDb, fileId: number, userEmail: string) => {
  const file = await prisma.localFile.findUnique({ where: { id: fileId } });
  if (!file) throw new HttpError(404, "Fichier introuvable.");
  if (!isRemovable(file)) {
    throw new HttpError(409, "Ce fichier ne peut pas être retiré : il ne pourrait pas être retéléchargé depuis Moodle.");
  }
  const freedBytes = await deleteLocalCopy(prisma, getUserMediaDir(userEmail), file);
  const updated = await prisma.localFile.findUniqueOrThrow({ where: { id: fileId } });
  return { file: checkFileLocalStatus(updated, userEmail), freedBytes };
};

/** Retire du hors ligne tous les fichiers retirables d'un cours. Les fichiers protégés restent. */
export const freeCourseSpace = async (prisma: UserDb, courseId: number, userEmail: string) => {
  const course = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true } });
  if (!course) throw new HttpError(404, "Cours introuvable.");

  const files = await prisma.localFile.findMany({
    where: {
      localPath: { not: null },
      OR: [
        { fileResource: { module: { courseId } } },
        { folderResource: { module: { courseId } } },
        { assignment: { courseId } },
        { submission: { assignment: { courseId } } },
      ],
    },
  });

  const baseDir = getUserMediaDir(userEmail);
  let freedBytes = 0;
  const removedIds: number[] = [];
  let kept = 0;
  for (const file of files) {
    if (!isRemovable(file)) {
      kept += 1;
      continue;
    }
    freedBytes += await deleteLocalCopy(prisma, baseDir, file);
    removedIds.push(file.id);
  }
  return { freedBytes, removed: removedIds.length, removedIds, kept };
};

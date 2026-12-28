import path from "node:path";
import multer from "multer";
import { HttpError } from "../utils/errors.js";

// 500 Mo : assez pour une vidéo de cours ou un enregistrement d'écran rendu en devoir.
// (Moodle peut imposer une limite plus basse au moment de l'envoi : réglage du site / du devoir.)
export const MAX_UPLOAD_FILE_BYTES = 500 * 1024 * 1024;
export const MAX_UPLOAD_FILES = 10;
export const MAX_COURSE_IMAGE_BYTES = 5 * 1024 * 1024;

const DOCUMENT_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/rtf",
  "application/vnd.ms-excel",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.oasis.opendocument.text",
  "application/vnd.oasis.opendocument.spreadsheet",
  "application/vnd.oasis.opendocument.presentation",
  "application/zip",
  "application/x-zip-compressed",
  "application/x-7z-compressed",
  "application/vnd.rar",
  "text/plain",
  "text/csv",
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/avif",
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
  "audio/webm",
  "audio/mp4",
  "audio/x-m4a",
  "video/mp4",
  "video/webm",
  "video/ogg",
  "video/quicktime",   // .mov (iPhone, Mac)
  "video/x-matroska",  // .mkv
  "video/x-msvideo",   // .avi
  "video/avi",
  "video/x-m4v",
  "video/3gpp",        // téléphones Android
  "video/mpeg",
]);

// Le navigateur ne connaît pas toujours le type d'une vidéo (souvent .mkv, parfois .mov) :
// il envoie alors application/octet-stream ou rien. On se fie à l'extension, pour les vidéos seulement.
const VIDEO_TYPE_BY_EXTENSION: Record<string, string> = {
  ".mp4": "video/mp4", ".m4v": "video/x-m4v", ".webm": "video/webm", ".ogv": "video/ogg",
  ".mov": "video/quicktime", ".mkv": "video/x-matroska", ".avi": "video/x-msvideo",
  ".3gp": "video/3gpp", ".mpeg": "video/mpeg", ".mpg": "video/mpeg",
};
const UNKNOWN_MIME_TYPES = new Set(["", "application/octet-stream"]);

/**
 * Type à enregistrer pour ce fichier, ou null s'il est refusé.
 * Une vidéo reconnue à son extension reçoit son vrai type (lu ensuite par le lecteur vidéo).
 */
export const acceptedMimeType = (allowed: ReadonlySet<string>, mimetype: string, filename: string): string | null => {
  const type = mimetype.toLowerCase();
  if (allowed.has(type)) return type;
  if (allowed !== DOCUMENT_MIME_TYPES || !UNKNOWN_MIME_TYPES.has(type)) return null;
  return VIDEO_TYPE_BY_EXTENSION[path.extname(filename).toLowerCase()] ?? null;
};

const COURSE_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/avif",
]);

interface UploadPolicy {
  allowedMimeTypes: ReadonlySet<string>;
  maxFileBytes: number;
  maxFiles: number;
}

const createUpload = ({ allowedMimeTypes, maxFileBytes, maxFiles }: UploadPolicy) =>
  multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxFileBytes,
      files: maxFiles,
      fieldSize: 1024 * 1024,
      fields: 20,
      parts: maxFiles + 20,
    },
    fileFilter: (_req, file, callback) => {
      const type = acceptedMimeType(allowedMimeTypes, file.mimetype ?? "", file.originalname ?? "");
      if (!type) {
        callback(new HttpError(415, "Type de fichier non autorisé."));
        return;
      }
      file.mimetype = type;
      callback(null, true);
    },
  });

/** Uploads de documents et fichiers d'activité Moodle. */
export const documentUpload = createUpload({
  allowedMimeTypes: DOCUMENT_MIME_TYPES,
  maxFileBytes: MAX_UPLOAD_FILE_BYTES,
  maxFiles: MAX_UPLOAD_FILES,
});

/** Image de couverture : seuls les formats raster sont acceptés. */
export const courseImageUpload = createUpload({
  allowedMimeTypes: COURSE_IMAGE_MIME_TYPES,
  maxFileBytes: MAX_COURSE_IMAGE_BYTES,
  maxFiles: 1,
});

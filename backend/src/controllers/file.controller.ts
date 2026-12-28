// src/controllers/file.controller.ts
import type { RequestHandler } from "express";
import { getAuthContext } from "../middlewares/authenticate.js";
import { errorMessage, HttpError } from "../utils/errors.js";
import { parseId } from "../utils/input.js";
import path from "path";
import * as fileService from "../services/file.service.js";
import { getUserMediaDir } from "../utils/storage.js";
import fs from "fs";
import { createMediaReadStream, readMediaFile } from "../utils/mediaCrypto.js";

// Types que le navigateur exécute comme une page (HTML, SVG, XML). Ouverts dans un onglet de
// l'application, ils pourraient lire la session. Même règle : frontend/src/utils/file.utils.js
const ACTIVE_CONTENT = /html|xml|xsl|svg/i;
const OFFICE_DOCUMENT = /^application\/vnd\.openxmlformats-/i; // docx, xlsx, pptx : sans danger
const isActiveContent = (mimeType: string): boolean =>
  ACTIVE_CONTENT.test(mimeType) && !OFFICE_DOCUMENT.test(mimeType);

const VERIFY_BEFORE_SEND_BYTES = 64 * 1024 * 1024;
import { pipeline } from "stream/promises";

export const getAllLocalFiles: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const files = await auth.prisma.localFile.findMany({ orderBy: { filename: "asc" } });
  const enrichedFiles = files.map(f => fileService.checkFileLocalStatus(f, auth.user.email));
  res.json({ files: enrichedFiles });
};

// GET /api/v1/files/:fileId/serve
export const serveFile: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const fileId = parseId(req.params.fileId);
  const { email } = auth.user;

  const file = await auth.prisma.localFile.findUnique({ where: { id: fileId } });
  if (!file) {
    return res.status(404).json({ error: "Métadonnées du fichier introuvables", code: "NOT_FOUND" });
  }

  const status = fileService.checkFileLocalStatus(file, email);

  // STRICT SRP : Si absent, on s'arrête là. C'est au front de lancer le download.
  if (!status.isDownloaded) {
    return res.status(404).json({ 
      error: "Fichier non disponible hors-ligne. Veuillez le télécharger.", 
      code: "NOT_DOWNLOADED" 
    });
  }

  const baseDir = getUserMediaDir(email);
  const fullPath = path.join(baseDir, status.localPath);

  const mimeType = file.mimeType || "application/octet-stream";
  const isActive = isActiveContent(mimeType);
  res.setHeader("Content-Type", isActive ? "application/octet-stream" : mimeType);
  res.setHeader("X-Content-Type-Options", "nosniff"); // le navigateur ne devine pas un autre type
  // "inline" essaie d'afficher dans le navigateur (ex: PDF), "attachment" force le téléchargement
  res.setHeader("Content-Disposition", `${isActive ? "attachment" : "inline"}; filename="${encodeURIComponent(file.filename)}"`);
  
  // Déchiffrement : jusqu'à 64 Mo, le fichier est vérifié (tag GCM) AVANT l'envoi ;
  // au-delà, il est déchiffré à la volée et le flux est coupé s'il a été altéré.
  try {
    if (fs.statSync(fullPath).size <= VERIFY_BEFORE_SEND_BYTES) {
      res.send(await readMediaFile(email, fullPath));
    } else {
      await pipeline(createMediaReadStream(email, fullPath), res);
    }
  } catch (err) {
    console.error(`[FILES] Cannot serve file ${fileId}: ${errorMessage(err)}`);
    if (!res.headersSent) {
      res.status(500).json({ error: "Fichier local illisible", code: "FILE_UNREADABLE" });
    } else {
      res.destroy();
    }
  }
};

// POST /api/v1/files/:fileId/download
export const downloadFile: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const fileId = parseId(req.params.fileId);
  const { email } = auth.user;

  const { file, wasAlreadyDownloaded } = await fileService.downloadSingleFile(auth.prisma, fileId, email, auth.moodleToken);
  
  const statusHttp = wasAlreadyDownloaded ? 200 : 201;
  const message = wasAlreadyDownloaded ? "Fichier déjà présent localement" : "Téléchargement réussi";

  res.status(statusHttp).json({ message, file });
};

// POST /api/v1/files/download-bulk
export const bulkDownload: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const { fileIds } = req.body; 
  const { email } = auth.user;

  if (!Array.isArray(fileIds) || fileIds.length === 0) {
    return res.status(400).json({ error: "Le tableau fileIds est requis et ne peut être vide" });
  }

  const results: {
    success: { id: number; filename: string }[];
    errors: { id: number; error: string }[];
  } = { success: [], errors: [] };

  for (const id of fileIds) {
    try {
      const { file } = await fileService.downloadSingleFile(auth.prisma, parseId(id), email, auth.moodleToken);
      results.success.push({ id, filename: file.filename });
    } catch (err) {
      if (!(err instanceof HttpError)) console.error(`[FILES] Bulk download: ${errorMessage(err)}`);
      results.errors.push({ id, error: err instanceof HttpError ? err.message : "Téléchargement impossible." });
    }
  }

  const statusCode = results.errors.length === 0 ? 200 : 207; // 207 Multi-Status
  res.status(statusCode).json(results);
};

const positiveId = (value: unknown): number | null => {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

// GET /api/v1/files/storage
export const getStorage: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  res.json(await fileService.getStorageUsage(auth.prisma, auth.user.email));
};

// DELETE /api/v1/files/:fileId/local
export const removeLocal: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const fileId = positiveId(req.params.fileId);
  if (!fileId) return res.status(400).json({ error: "Identifiant de fichier invalide." });
  res.json(await fileService.removeLocalFile(auth.prisma, fileId, auth.user.email));
};

// POST /api/v1/files/free-space { courseId }
export const freeSpace: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const courseId = positiveId(req.body?.courseId);
  if (!courseId) return res.status(400).json({ error: "Le cours (courseId) est obligatoire." });
  res.json(await fileService.freeCourseSpace(auth.prisma, courseId, auth.user.email));
};

// src/controllers/reading.controller.ts
import type { RequestHandler } from "express";
import { getAuthContext } from "../middlewares/authenticate.js";
import * as readingService from "../services/reading.service.js";

const positiveId = (value: unknown): number | null => {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

// GET /api/v1/reading/recent?limit=
export const listRecent: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const limit = req.query.limit === undefined ? 6 : positiveId(req.query.limit);
  if (limit === null) return res.status(400).json({ error: "limit invalide." });
  res.json({ recent: await readingService.listRecent(auth.prisma, limit) });
};

// GET /api/v1/reading/files/:fileId
export const getReading: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const fileId = positiveId(req.params.fileId);
  if (!fileId) return res.status(400).json({ error: "Identifiant de fichier invalide." });
  res.json({ reading: await readingService.getReading(auth.prisma, fileId) });
};

// PUT /api/v1/reading/files/:fileId { position?, total? }
export const saveReading: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const fileId = positiveId(req.params.fileId);
  if (!fileId) return res.status(400).json({ error: "Identifiant de fichier invalide." });
  res.json({ reading: await readingService.saveReading(auth.prisma, fileId, req.body ?? {}) });
};

// DELETE /api/v1/reading/files/:fileId
export const forgetReading: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const fileId = positiveId(req.params.fileId);
  if (!fileId) return res.status(400).json({ error: "Identifiant de fichier invalide." });
  await readingService.forgetReading(auth.prisma, fileId);
  res.status(204).end();
};

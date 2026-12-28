// src/controllers/note.controller.ts
import type { RequestHandler } from "express";
import { getAuthContext } from "../middlewares/authenticate.js";
import * as noteService from "../services/note.service.js";

const positiveId = (value: unknown): number | null => {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

// GET /api/v1/notes?courseId=
export const listNotes: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const courseId = req.query.courseId === undefined ? undefined : positiveId(req.query.courseId);
  if (courseId === null) return res.status(400).json({ error: "Identifiant de cours invalide." });
  res.json({ notes: await noteService.listNotes(auth.prisma, courseId) });
};

// PUT /api/v1/notes/modules/:moduleId { content }
export const saveModuleNote: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const moduleId = positiveId(req.params.moduleId);
  if (!moduleId) return res.status(400).json({ error: "Identifiant de ressource invalide." });
  const note = await noteService.saveModuleNote(auth.prisma, moduleId, req.body?.content);
  res.json({ note });
};

// DELETE /api/v1/notes/:id
export const deleteNote: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const id = positiveId(req.params.id);
  if (!id) return res.status(400).json({ error: "Identifiant de note invalide." });
  await noteService.deleteNote(auth.prisma, id);
  res.status(204).end();
};

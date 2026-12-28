// src/controllers/completion.controller.ts
import type { RequestHandler } from "express";
import { getAuthContext } from "../middlewares/authenticate.js";
import * as completionService from "../services/completion.service.js";

const positiveId = (value: unknown): number | null => {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

// GET /api/v1/completion/progress?courseId=
export const getProgress: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const courseId = req.query.courseId === undefined ? undefined : positiveId(req.query.courseId);
  if (courseId === null) return res.status(400).json({ error: "Identifiant de cours invalide." });
  res.json({ progress: await completionService.getProgress(auth.prisma, courseId) });
};

// PUT /api/v1/completion/modules/:moduleId { completed }
export const setModuleCompletion: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const moduleId = positiveId(req.params.moduleId);
  if (!moduleId) return res.status(400).json({ error: "Identifiant d'activité invalide." });
  const completion = await completionService.setModuleCompletion(auth.prisma, moduleId, req.body?.completed);
  res.json({ completion });
};

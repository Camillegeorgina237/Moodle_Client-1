// src/controllers/module.controller.ts
import type { RequestHandler } from "express";
import { getAuthContext } from "../middlewares/authenticate.js";
import { isHttpUrl, isOptionalText, parseId } from "../utils/input.js";
import * as moduleService from "../services/module.service.js";

// POST /api/modules/courses/:courseId/sections/:sectionId
export const createModule: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const courseId = parseId(req.params.courseId);
  const sectionId = parseId(req.params.sectionId);
  const { modType, name, intro, externalUrl } = req.body;
  const files = Array.isArray(req.files) ? req.files : undefined; // Géré par Multer

  if (!modType || !name || typeof name !== "string") {
    return res.status(400).json({ error: "modType and name are required" });
  }

  if (!moduleService.isModType(modType)) {
    return res.status(400).json({ error: `Invalid modType. Must be one of: ${moduleService.MOD_TYPES.join(", ")}` });
  }

  if (!isOptionalText(intro)) {
    return res.status(400).json({ error: "intro must be text" });
  }

  // Ce lien est ouvert par les étudiants : un lien javascript: s'exécuterait dans l'application
  if (modType === "url" && !isHttpUrl(externalUrl)) {
    return res.status(400).json({ error: "externalUrl must be a full http(s) address for modType 'url'" });
  }

  const module = await moduleService.createModuleLocally(
    auth.prisma,
    auth.user.email,
    courseId,
    sectionId,
    modType,
    name,
    intro,
    externalUrl,
    files
  );

  res.status(201).json({ message: "Module created locally. Ready for sync.", module });
};

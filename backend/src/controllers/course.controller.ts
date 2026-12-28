// src/controllers/course.controller.ts
import type { RequestHandler } from "express";
import { getAuthContext, requireMoodleToken } from "../middlewares/authenticate.js";
import { isOptionalText, parseId } from "../utils/input.js";
import * as courseService from "../services/course.service.js";
import { STAFF_ROLES } from "../types/auth.js";

// ─── ONLINE ──────────────────────────────────────────────────

// GET /api/courses/catalogue?search=&categoryId=&page=&perPage=
export const getCatalogue: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const { search, categoryId, page, perPage } = req.query;
  const result = await courseService.getCatalogue(requireMoodleToken(auth), {
    search:     typeof search === "string" ? search : "",
    categoryId: categoryId ? Number(categoryId) : undefined,
    page:       page       ? Number(page)       : 0,
    perPage:    perPage    ? Number(perPage)     : 20,
  });
  res.json(result);
};

// POST /api/courses/:serverId/enroll
export const enrollCourse: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const courseServerId = Number(req.params.serverId);
  if (!courseServerId) return res.status(400).json({ error: "Invalid course server ID" });

  const result = await courseService.enrollCourse(auth.prisma, requireMoodleToken(auth), courseServerId);
  res.status(201).json(result);
};

// DELETE /api/courses/:serverId/enroll
export const unenrollCourse: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const courseServerId = Number(req.params.serverId);
  if (!courseServerId) return res.status(400).json({ error: "Invalid course server ID" });

  const result = await courseService.unenrollCourse(auth.prisma, requireMoodleToken(auth), courseServerId);
  res.json(result);
};

// ─── OFFLINE ─────────────────────────────────────────────────
export const createLocalCourse: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const { title, shortName, summary, categoryId, numSections } = req.body;
  const file = req.file; // Géré par Multer

  if (!title || typeof title !== "string") {
    return res.status(400).json({ error: "title is required" });
  }
  if (!isOptionalText(shortName) || !isOptionalText(summary)) {
    return res.status(400).json({ error: "shortName and summary must be text" });
  }

  const course = await courseService.createCourseLocally(
    auth.prisma,
    auth.user.email,
    {
      title,
      shortName: shortName ?? undefined,
      summary: summary ?? undefined,
      categoryId: categoryId ? Number(categoryId) : 1, // Par défaut 1 selon la demande
      numSections: numSections ? Number(numSections) : 1,
    },
    file
  );
  res.status(201).json({ message: "Course created locally. Ready for sync.", course });
};

export const getLocalCourses: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const courses = await courseService.getLocalCourses(auth.prisma);
  res.json({ courses });
};

export const getLocalCourseById: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const course = await courseService.getLocalCourseById(auth.prisma, parseId(req.params.id));
  res.json({ course });
};

export const getLocalAssignments: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const assignments = await courseService.getLocalAssignmentsByCourse(auth.prisma, parseId(req.params.id));
  res.json({ assignments });
};

// Remplace getLocalResources
export const getLocalFiles: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const files = await courseService.getLocalFilesByCourse(auth.prisma, parseId(req.params.id));
  res.json({ files });
};

export const getLocalGrades: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const grades = await courseService.getLocalGradesByCourse(auth.prisma, parseId(req.params.id));
  res.json({ grades });
};

export const getLocalSections: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const sections = await courseService.getLocalSectionsByCourse(auth.prisma, parseId(req.params.id));
  res.json({ sections });
};

export const createLocalSection: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const localCourseId = Number(req.params.id);
  const { name } = req.body ?? {};

  if (!Number.isSafeInteger(localCourseId) || localCourseId <= 0) {
    return res.status(400).json({ error: "Identifiant de cours invalide." });
  }
  if (typeof name !== "string") {
    return res.status(400).json({ error: "Le nom de la section est obligatoire." });
  }

  const section = await courseService.createLocalSection(auth.prisma, localCourseId, name);
  res.status(201).json({ section });
};

// Nouvel endpoint pour le calendrier
export const getLocalEvents: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const events = await courseService.getLocalEventsByCourse(auth.prisma, parseId(req.params.id));
  res.json({ events });
};

export const getLocalParticipants: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const includeEmail = (STAFF_ROLES as readonly string[]).includes(auth.user.role);
  const participants = await courseService.getLocalParticipantsByCourse(auth.prisma, parseId(req.params.id), { includeEmail });
  res.json({ participants });
};

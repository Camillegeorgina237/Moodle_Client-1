// Petits raccourcis pour appeler l'API comme le ferait le frontend.
import request from "supertest";
import app from "../../src/app.js";
import { API_PREFIX } from "../../src/routes/index.js";
import { authHeader, dbOf, type TestProfile } from "./db.js";

type Method = "get" | "post" | "put" | "patch" | "delete";

/** Requête sans connexion : api("post", "/auth/login").send({...}) */
export const api = (method: Method, path: string) => request(app)[method](`${API_PREFIX}${path}`);

/** Requête au nom d'un profil connecté : apiAs(prof, "get", "/courses") */
export const apiAs = (p: Pick<TestProfile, "token">, method: Method, path: string) =>
  api(method, path).set(authHeader(p));

let serverId = 100;

/** Cours synchronisé auquel le profil est inscrit */
export const createCourse = async (p: TestProfile, title = "Algorithmique") => {
  const db = dbOf(p);
  const id = ++serverId;
  await db.courseEnrollment.create({ data: { courseServerId: id } });
  return db.course.create({ data: { title, server_id: id } });
};

type AssignmentOptions = {
  requiresText?: boolean;
  requiresFile?: boolean;
  wordLimit?: number;
  maxFiles?: number;
  maxFileSize?: number;
  maxGrade?: number;
};

/** Devoir d'un cours, avec les contraintes voulues */
export const createAssignment = (p: TestProfile, courseId: number, options: AssignmentOptions = {}) =>
  dbOf(p).assignment.create({ data: { courseId, name: "TP 1", server_id: ++serverId, ...options } });

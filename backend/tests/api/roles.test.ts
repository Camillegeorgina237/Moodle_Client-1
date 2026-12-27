import { describe, expect, it } from "vitest";
import { listRoutes } from "../../src/routes/index.js";
import { api, apiAs, createAssignment, createCourse } from "../helpers/api.js";
import { createTestProfile, dbOf } from "../helpers/db.js";

describe("Droits par rôle", () => {
  it("seules la connexion, la création, la liste des profils et le mot de passe oublié sont publiques", () => {
    const publiques = listRoutes().filter((r) => r.auth === "public").map((r) => `${r.method} ${r.path}`);
    // reset-password : protégée par les identifiants Moodle et les limites d'essais du login
    expect(publiques.sort()).toEqual([
      "GET /api/v1/auth/profiles",
      "POST /api/v1/auth/login",
      "POST /api/v1/auth/profiles",
      "POST /api/v1/auth/profiles/reset-password",
    ]);
  });

  it("un étudiant ne peut ni créer un cours, ni créer une activité, ni noter", async () => {
    const etudiant = await createTestProfile({ role: "STUDENT" });
    const course = await createCourse(etudiant);
    const devoir = await createAssignment(etudiant, course.id);
    const copie = await dbOf(etudiant).assignmentSubmission.create({ data: { assignmentId: devoir.id } });

    expect((await apiAs(etudiant, "post", "/courses").send({ title: "Pirate" })).status).toBe(403);
    expect((await apiAs(etudiant, "post", `/modules/courses/${course.id}/sections/1`)).status).toBe(403);
    expect((await apiAs(etudiant, "put", `/submissions/${copie.id}/grade`).send({ grade: 20 })).status).toBe(403);

    expect(await dbOf(etudiant).course.count()).toBe(1);
    expect((await dbOf(etudiant).assignmentSubmission.findFirstOrThrow()).grade).toBeNull();
  });

  it.each(["TEACHER", "ADMIN"] as const)("un profil %s peut créer un cours", async (role) => {
    const p = await createTestProfile({ role });
    expect((await apiAs(p, "post", "/courses").send({ title: "Réseaux" })).status).toBe(201);
  });
});

describe("CORS", () => {
  const depuis = (origin: string) => api("get", "/health").set("Origin", origin);

  it("accepte l'origine configurée", async () => {
    const res = await depuis("http://localhost:5173");
    expect(res.status).toBe(200);
    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
  });

  it("refuse une autre origine, même si elle commence pareil", async () => {
    for (const origin of ["http://localhost:51730", "http://localhost:5173.pirate.com", "http://pirate.com", "null"]) {
      const res = await depuis(origin);
      expect(res.status).toBe(403);
      expect(res.headers).not.toHaveProperty("access-control-allow-origin");
    }
  });
});

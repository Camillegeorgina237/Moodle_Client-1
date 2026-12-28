import { afterEach, describe, expect, it, vi } from "vitest";
import { masterDb } from "../../src/config/db.js";
import { env } from "../../src/config/env.js";
import { api, apiAs } from "../helpers/api.js";
import { createTestProfile, dbOf, initTestDb } from "../helpers/db.js";
import { mockMoodle } from "../helpers/sync.js";

const login = (username: string, clientPassword: string) =>
  api("post", "/auth/login").send({ username, clientPassword });

afterEach(() => vi.unstubAllGlobals());

describe("POST /auth/login", () => {
  it("connecte avec le nom d'utilisateur ou l'email, même si Moodle est injoignable", async () => {
    const p = await createTestProfile();
    for (const identifiant of [p.username, p.email]) {
      const res = await login(identifiant, p.password);
      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({ email: p.email, role: "STUDENT" });
      expect((await apiAs(res.body, "get", "/auth/me")).status).toBe(200);
    }
  });

  it("ne renvoie ni le hash du mot de passe ni le token Moodle", async () => {
    const p = await createTestProfile();
    const { body } = await login(p.username, p.password);
    expect(body.user).not.toHaveProperty("clientPasswordHash");
    expect(body.user).not.toHaveProperty("moodleToken");
  });

  it("refuse un mauvais mot de passe, un profil inconnu et un formulaire vide", async () => {
    const p = await createTestProfile();
    expect((await login(p.username, "mauvais")).status).toBe(401);
    expect((await login("inconnu", "Password-123")).status).toBe(401);
    expect((await api("post", "/auth/login").send({})).status).toBe(400);
  });

  it("bloque le profil après trop d'échecs, même avec le bon mot de passe", async () => {
    const p = await createTestProfile();
    for (let i = 0; i < env.LOGIN_MAX_ATTEMPTS; i++) {
      expect((await login(p.username, "mauvais")).status).toBe(401);
    }
    expect((await login(p.username, p.password)).status).toBe(429);
    // L'email du même profil partage le même compteur
    expect((await login(p.email, p.password)).status).toBe(429);

    const autre = await createTestProfile();
    expect((await login(autre.username, autre.password)).status).toBe(200);
  });

  it("met à jour le rôle quand Moodle répond", async () => {
    const p = await createTestProfile({ role: "STUDENT" });
    mockMoodle({ core_webservice_get_site_info: { userid: 1, userissiteadmin: true } });
    const res = await login(p.username, p.password);
    expect(res.body.user.role).toBe("ADMIN");
    expect((await masterDb.profile.findUniqueOrThrow({ where: { email: p.email } })).role).toBe("ADMIN");
  });
});

describe("POST /auth/profiles : création d'un profil", () => {
  const profil = {
    email: "Nadia@Ecole.fr",
    username: "nadia",
    serverPassword: "moodle-secret",
    clientPassword: "motdepasse-local",
  };
  const stubTokenMoodle = (body: unknown) =>
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body))));

  it("crée le profil avec le rôle Moodle et un token Moodle chiffré", async () => {
    await initTestDb();
    stubTokenMoodle({ token: "token-moodle-clair" });
    mockMoodle({
      core_webservice_get_site_info: { userid: 42, fullname: "Nadia B.", userissiteadmin: true },
    });

    const res = await api("post", "/auth/profiles").send(profil);
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: "nadia@ecole.fr", name: "Nadia B.", role: "ADMIN", moodleUserId: 42 });

    const { dbPath } = await masterDb.profile.findUniqueOrThrow({ where: { username: "nadia" } });
    const { getDb } = await import("../../src/config/db.js");
    const user = await getDb("nadia@ecole.fr", dbPath).localUser.findFirstOrThrow();
    expect(user.moodleToken).toMatch(/^enc:v2:/);
    expect(user.moodleToken).not.toContain("token-moodle-clair");
    expect(user.clientPasswordHash).toMatch(/^pw:/);

    // Une seconde création avec le même email est refusée
    expect((await api("post", "/auth/profiles").send(profil)).status).toBe(409);
  });

  it("ne crée rien si Moodle refuse les identifiants", async () => {
    await initTestDb();
    stubTokenMoodle({ error: "Invalid login, please try again", errorcode: "invalidlogin" });
    const res = await api("post", "/auth/profiles").send({ ...profil, email: "x@ecole.fr", username: "x" });
    expect(res.status).toBe(502);
    expect(await masterDb.profile.findUnique({ where: { email: "x@ecole.fr" } })).toBeNull();
  });

  it("refuse un email invalide et un mot de passe local trop court", async () => {
    const res = await api("post", "/auth/profiles").send({ ...profil, email: "pas-un-email", clientPassword: "court" });
    expect(res.status).toBe(400);
    expect(res.body.errors).toHaveLength(2);
  });
});

describe("GET /auth/profiles : liste publique", () => {
  it("ne montre ni l'email ni le rôle", async () => {
    const p = await createTestProfile({ role: "TEACHER" });
    const res = await api("get", "/auth/profiles");
    expect(res.status).toBe(200);
    const vu = res.body.profiles.find((x: { username: string }) => x.username === p.username);
    // La photo est publique (écran « Qui se connecte ? »), pas l'email ni le rôle
    expect(Object.keys(vu).sort()).toEqual(["avatar", "createdAt", "id", "lastLoginAt", "name", "username"]);
  });
});

describe("Session et mot de passe", () => {
  it("POST /auth/logout rend l'ancien token inutilisable", async () => {
    const p = await createTestProfile();
    expect((await apiAs(p, "post", "/auth/logout")).status).toBe(204);
    expect((await apiAs(p, "get", "/auth/me")).status).toBe(401);
  });

  it("changer le mot de passe ferme les anciennes sessions et garde la nouvelle", async () => {
    const p = await createTestProfile();
    const res = await apiAs(p, "patch", "/auth/me/password").send({
      currentPassword: p.password,
      newPassword: "Nouveau-456",
    });
    expect(res.status).toBe(200);
    expect((await apiAs(p, "get", "/auth/me")).status).toBe(401);
    expect((await apiAs(res.body, "get", "/auth/me")).status).toBe(200);
    expect((await login(p.username, p.password)).status).toBe(401);
    expect((await login(p.username, "Nouveau-456")).status).toBe(200);
  });

  it("refuse de changer le mot de passe si l'actuel est faux ou le nouveau trop court", async () => {
    const p = await createTestProfile();
    const change = (currentPassword: string, newPassword: string) =>
      apiAs(p, "patch", "/auth/me/password").send({ currentPassword, newPassword });
    expect((await change("faux", "Nouveau-456")).status).toBe(400);
    expect((await change(p.password, "court")).status).toBe(400);
    expect((await login(p.username, p.password)).status).toBe(200);
  });

  it("PATCH /auth/me enregistre le nom et le marque à envoyer à Moodle", async () => {
    const p = await createTestProfile();
    const res = await apiAs(p, "patch", "/auth/me").send({ name: "  Nouveau Nom " });
    expect(res.body.user).toMatchObject({ name: "Nouveau Nom", syncStatus: "PENDING_PUSH" });
    expect((await apiAs(p, "patch", "/auth/me").send({ name: "  " })).status).toBe(400);
    expect((await dbOf(p).localUser.findFirstOrThrow()).name).toBe("Nouveau Nom");
  });
});

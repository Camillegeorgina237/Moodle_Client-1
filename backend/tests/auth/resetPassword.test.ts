import { afterEach, describe, expect, it, vi } from "vitest";
import { api, apiAs } from "../helpers/api.js";
import { createTestProfile, dbOf } from "../helpers/db.js";
import { mockMoodle } from "../helpers/sync.js";

const reset = (body: object) => api("post", "/auth/profiles/reset-password").send(body);
const login = (username: string, clientPassword: string) =>
  api("post", "/auth/login").send({ username, clientPassword });
const stubTokenMoodle = (body: unknown) =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body))));
const moodleIdOf = (username: string) => 1000 + Number(username.replace(/\D/g, ""));

afterEach(() => vi.unstubAllGlobals());

describe("POST /auth/profiles/reset-password : mot de passe local oublié", () => {
  it("avec les bons identifiants Moodle : nouveau mot de passe, données gardées, anciennes sessions fermées", async () => {
    const p = await createTestProfile();
    await dbOf(p).localUser.update({ where: { id: p.id }, data: { name: "Nom gardé" } });
    stubTokenMoodle({ token: "nouveau-token-moodle" });
    mockMoodle({ core_webservice_get_site_info: { userid: moodleIdOf(p.username) } });

    const res = await reset({ username: p.username, serverPassword: "moodle-ok", newPassword: "nouveau-mdp-1" });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: p.email, name: "Nom gardé" });
    expect((await apiAs(res.body, "get", "/auth/me")).status).toBe(200);

    expect((await login(p.username, p.password)).status).toBe(401);
    expect((await login(p.username, "nouveau-mdp-1")).status).toBe(200);
    // l'ancien JWT ne marche plus
    expect((await apiAs(p, "get", "/auth/me")).status).toBe(401);

    const user = await dbOf(p).localUser.findFirstOrThrow();
    expect(user.moodleToken).not.toContain("nouveau-token-moodle");
  });

  it("Moodle refuse les identifiants : 502 et rien ne change", async () => {
    const p = await createTestProfile();
    stubTokenMoodle({ error: "Invalid login", errorcode: "invalidlogin" });
    const res = await reset({ username: p.username, serverPassword: "faux", newPassword: "nouveau-mdp-1" });
    expect(res.status).toBe(502);
    expect((await login(p.username, p.password)).status).toBe(200);
  });

  it("compte Moodle différent de celui du profil : 403 et rien ne change", async () => {
    const p = await createTestProfile();
    stubTokenMoodle({ token: "token-autre-compte" });
    mockMoodle({ core_webservice_get_site_info: { userid: 999999 } });
    const res = await reset({ username: p.username, serverPassword: "moodle-ok", newPassword: "nouveau-mdp-1" });
    expect(res.status).toBe(403);
    expect((await login(p.username, p.password)).status).toBe(200);
  });

  it("profil inconnu : 404 ; champs manquants ou mot de passe trop court : 400", async () => {
    expect((await reset({ username: "personne", serverPassword: "x", newPassword: "nouveau-mdp-1" })).status).toBe(404);
    const res = await reset({ username: "", newPassword: "court" });
    expect(res.status).toBe(400);
    expect(res.body.errors).toHaveLength(3);
  });
});

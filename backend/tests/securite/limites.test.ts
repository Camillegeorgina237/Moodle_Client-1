import { describe, expect, it } from "vitest";
import { env } from "../../src/config/env.js";
import { api, apiAs } from "../helpers/api.js";
import { createTestProfile, initTestDb } from "../helpers/db.js";

const MAX = env.LOGIN_MAX_ATTEMPTS;
// Une adresse par test : les compteurs par adresse sont communs à tout le fichier
const depuis = (ip: string, chemin: string, body: object) =>
  api("post", chemin).set("X-Forwarded-For", ip).send(body);

describe("Limites d'essais", () => {
  it("un même ordinateur ne peut pas essayer un mot de passe sur beaucoup de comptes", async () => {
    await initTestDb();
    const essai = (n: number) => depuis("10.2.0.1", "/auth/login", { username: `inconnu${n}`, clientPassword: "x" });
    for (let i = 0; i < MAX * 4; i++) expect((await essai(i)).status).toBe(401);
    expect((await essai(999)).status).toBe(429);
  });

  it("changer d'adresse ne remet pas à zéro le compteur d'un profil", async () => {
    const p = await createTestProfile();
    for (let i = 0; i < MAX; i++) {
      expect((await depuis(`10.2.1.${i}`, "/auth/login", { username: p.username, clientPassword: "faux" })).status).toBe(401);
    }
    expect((await depuis("10.2.1.200", "/auth/login", { username: p.username, clientPassword: p.password })).status).toBe(429);
  });

  // FAILLE CONNUE : même cause que l'identifiant objet de injections.test.ts
  it.fails("un filtre à la place de l'identifiant ne contourne pas le compteur du profil", async () => {
    const p = await createTestProfile();
    const codes: number[] = [];
    for (let i = 0; i <= MAX; i++) {
      const res = await depuis(`10.2.2.${i}`, "/auth/login", {
        username: { equals: p.username }, email: `leurre${i}`, clientPassword: "faux",
      });
      codes.push(res.status);
    }
    // 401 = le mot de passe a été comparé à celui du profil
    expect(codes.filter((c) => c === 401).length).toBeLessThanOrEqual(MAX);
  });

  it("« mot de passe oublié » et la connexion partagent le même compteur", async () => {
    const p = await createTestProfile();
    for (let i = 0; i < MAX; i++) {
      const res = await depuis(`10.2.3.${i}`, "/auth/profiles/reset-password", {
        username: p.username, serverPassword: "faux", newPassword: "Nouveau-456",
      });
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).not.toBe(429);
    }
    expect((await depuis("10.2.3.200", "/auth/login", { username: p.username, clientPassword: p.password })).status).toBe(429);
  });

  it("limite les créations de profil refusées", async () => {
    const creer = () => depuis("10.2.4.1", "/auth/profiles", {});
    for (let i = 0; i < MAX; i++) expect((await creer()).status).toBe(400);
    expect((await creer()).status).toBe(429);
  });

  it("une session volée ne permet pas de deviner le mot de passe local", async () => {
    const p = await createTestProfile();
    const changer = (currentPassword: string) =>
      apiAs(p, "patch", "/auth/me/password").send({ currentPassword, newPassword: "Nouveau-456" });
    for (let i = 0; i < MAX; i++) expect((await changer(`faux${i}`)).status).toBe(400);
    expect((await changer(p.password)).status).toBe(429);
    // La suppression du profil demande le même mot de passe : elle est bloquée aussi
    expect((await apiAs(p, "delete", "/auth/me").send({ clientPassword: p.password })).status).toBe(429);
  });

  it("refuse un corps JSON trop gros", async () => {
    const p = await createTestProfile();
    const res = await apiAs(p, "patch", "/auth/me").send({ name: "x".repeat(200 * 1024) });
    expect(res.status).toBe(413);
  });
});

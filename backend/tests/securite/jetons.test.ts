import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { describe, expect, it } from "vitest";
import { env } from "../../src/config/env.js";
import { api } from "../helpers/api.js";
import { createTestProfile, type TestProfile } from "../helpers/db.js";

const me = (authorization: string) => api("get", "/auth/me").set("Authorization", authorization);

const contenu = (p: TestProfile) => ({
  id: p.id, email: p.email, username: p.username, role: p.role, tv: p.tokenVersion,
});

const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

describe("Jetons de session falsifiés", () => {
  it("refuse un jeton sans signature (alg: none)", async () => {
    const p = await createTestProfile();
    for (const alg of ["none", "None", "NONE"]) {
      const jeton = `${b64({ alg, typ: "JWT" })}.${b64(contenu(p))}.`;
      expect((await me(`Bearer ${jeton}`)).status).toBe(401);
    }
  });

  it("refuse un jeton signé avec une clé RSA choisie par l'attaquant", async () => {
    const p = await createTestProfile();
    const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    const jeton = jwt.sign(contenu(p), privateKey, { algorithm: "RS256" });
    expect((await me(`Bearer ${jeton}`)).status).toBe(401);
  });

  it("refuse un vrai jeton dont le contenu a été remplacé par celui d'un autre profil", async () => {
    const attaquant = await createTestProfile();
    const victime = await createTestProfile({ role: "ADMIN" });
    const [entete, , signature] = attaquant.token.split(".");
    expect((await me(`Bearer ${entete}.${b64(contenu(victime))}.${signature}`)).status).toBe(401);
  });

  it("refuse un jeton bien signé mais sans version de session, ou avec une autre version", async () => {
    const p = await createTestProfile();
    const { tv, ...sansVersion } = contenu(p);
    for (const payload of [sansVersion, { ...sansVersion, tv: tv + 1 }, { ...sansVersion, tv: String(tv) }]) {
      const jeton = jwt.sign(payload, env.JWT_SECRET, { expiresIn: "1h" });
      expect((await me(`Bearer ${jeton}`)).status).toBe(401);
    }
  });

  it("n'accepte le jeton que dans l'en-tête Authorization: Bearer", async () => {
    const p = await createTestProfile();
    expect((await me(p.token)).status).toBe(401);
    expect((await me(`Basic ${p.token}`)).status).toBe(401);
    expect((await api("get", `/auth/me?token=${p.token}&access_token=${p.token}`)).status).toBe(401);
    expect((await api("get", "/auth/me").set("Cookie", `access_token=${p.token}`)).status).toBe(401);
    expect((await me(`Bearer ${p.token}`)).status).toBe(200);
  });

  it("donne une durée de vie limitée aux jetons", async () => {
    const p = await createTestProfile();
    const { iat, exp } = jwt.decode(p.token) as { iat: number; exp: number };
    expect(exp - iat).toBe(24 * 60 * 60); // JWT_EXPIRES_IN = "1d" dans tests/setup.ts
  });
});

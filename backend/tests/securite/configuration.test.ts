import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const original = { ...process.env };
const cle = (octet: number, taille = 32) => Buffer.alloc(taille, octet).toString("base64");

beforeEach(() => vi.resetModules());
afterEach(() => {
  process.env = { ...original };
});

const chargerCors = async (valeur: string, nodeEnv = "test") => {
  process.env.CORS_ORIGIN = valeur;
  process.env.NODE_ENV = nodeEnv;
  return (await import("../../src/config/env.js")).env.CORS_ORIGIN;
};
const chargerCles = async (cles: string, active = "v1") => {
  process.env.ENCRYPTION_KEYS = cles;
  process.env.ACTIVE_KEY_ID = active;
  return import("../../src/config/keys.js");
};

describe("Le serveur refuse de démarrer avec une configuration dangereuse", () => {
  it("CORS ouvert à tous en production", async () => {
    await expect(chargerCors("*", "production")).rejects.toThrow(/CORS_ORIGIN/);
  });

  it.each(["localhost:5173", "file:///tmp/page.html", "pas une adresse"])("origine CORS invalide : %s", async (origine) => {
    await expect(chargerCors(origine)).rejects.toThrow(/CORS_ORIGIN/);
  });

  it.each([
    ["trop courte", `v1:${cle(1, 16)}`],
    ["pas en base64", "v1:motdepasse"],
    ["sans identifiant", cle(1)],
    ["identifiant en double", `v1:${cle(1)},v1:${cle(2)}`],
  ])("clé de chiffrement %s", async (_cas, cles) => {
    const erreur = await chargerCles(cles).then(() => null, (e: Error) => e);
    expect(erreur?.message).toMatch(/ENCRYPTION_KEYS/);
    // Le message ne recopie jamais la clé (il finit dans les journaux)
    for (const morceau of [cle(1, 16), cle(1), cle(2), "motdepasse"]) expect(erreur!.message).not.toContain(morceau);
  });

  it("clé active absente du trousseau", async () => {
    await expect(chargerCles(`v1:${cle(1)}`, "v9")).rejects.toThrow(/ACTIVE_KEY_ID/);
  });

  it.each(["JWT_SECRET", "ENCRYPTION_KEYS", "ACTIVE_KEY_ID", "MOODLE_URL"])("variable %s absente", async (nom) => {
    process.env[nom] = ""; // vide et non supprimée : dotenv relirait le .env du développeur
    await expect(import("../../src/config/env.js")).rejects.toThrow(nom);
  });
});

describe("Sous-clés", () => {
  it("chaque usage et chaque clé maître donnent une sous-clé différente", async () => {
    const { getSubKey } = await chargerCles(`v1:${cle(1)},v2:${cle(2)}`);
    const sousCles = [
      getSubKey("password"), getSubKey("moodle-token"), getSubKey("db:a@x.fr"), getSubKey("db:b@x.fr"),
      getSubKey("password", "v2"),
    ].map((k) => k!.toString("hex"));
    expect(new Set(sousCles).size).toBe(sousCles.length);
    expect(sousCles).not.toContain(Buffer.alloc(32, 1).toString("hex"));
  });
});

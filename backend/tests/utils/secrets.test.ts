import crypto from "node:crypto";
import bcrypt from "bcrypt";
import { describe, expect, it } from "vitest";
import { getSubKey } from "../../src/config/keys.js";
import { hashPassword, sealHash, verifyPassword } from "../../src/utils/password.js";
import { decryptSecret, encryptSecret, needsReencrypt } from "../../src/utils/secretBox.js";

const EMAIL = "a@example.com";

/** Remplace le dernier bloc (données chiffrées) par d'autres octets */
const alterer = (valeur: string): string => {
  const blocs = valeur.split(":");
  const data = Buffer.from(blocs.pop()!, "base64");
  data[0]! ^= 1;
  return [...blocs, data.toString("base64")].join(":");
};

describe("Mot de passe local", () => {
  it("accepte le bon mot de passe et refuse les autres", async () => {
    const stored = await hashPassword("Password-123", EMAIL);
    expect(await verifyPassword("Password-123", stored, EMAIL)).toEqual({ valid: true, needsRehash: false });
    expect((await verifyPassword("password-123", stored, EMAIL)).valid).toBe(false);
    expect((await verifyPassword("Password-123", null, EMAIL)).valid).toBe(false);
  });

  it("un hash copié dans un autre profil, ou modifié, ne marche pas", async () => {
    const stored = await hashPassword("Password-123", EMAIL);
    expect((await verifyPassword("Password-123", stored, "b@example.com")).valid).toBe(false);
    expect((await verifyPassword("Password-123", alterer(stored), EMAIL)).valid).toBe(false);
  });

  it("accepte un ancien hash bcrypt et demande de le remplacer", async () => {
    const ancien = await bcrypt.hash("Password-123", 4);
    for (const stored of [ancien, sealHash(ancien, EMAIL)]) {
      expect(await verifyPassword("Password-123", stored, EMAIL)).toEqual({ valid: true, needsRehash: true });
      expect((await verifyPassword("faux", stored, EMAIL)).valid).toBe(false);
    }
  });
});

describe("Token Moodle chiffré", () => {
  it("se relit, et change à chaque chiffrement", () => {
    const a = encryptSecret("token");
    expect(a).not.toContain("token");
    expect(encryptSecret("token")).not.toBe(a);
    expect(decryptSecret(a)).toBe("token");
    expect(needsReencrypt(a)).toBe(false);
  });

  it("renvoie null si la valeur est modifiée, vide ou d'une clé inconnue", () => {
    const valeur = encryptSecret("token");
    expect(decryptSecret(alterer(valeur))).toBeNull();
    expect(decryptSecret(valeur.replace("enc:v2:v1:", "enc:v2:v9:"))).toBeNull();
    expect(decryptSecret(null)).toBeNull();
  });

  it("relit une valeur chiffrée avec une autre clé du trousseau et demande de la rechiffrer", () => {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", getSubKey("moodle-token", "v2")!, iv);
    const data = Buffer.concat([cipher.update("ancien token"), cipher.final()]);
    const valeur = `enc:v2:v2:${[iv, cipher.getAuthTag(), data].map((b) => b.toString("base64")).join(":")}`;
    expect(decryptSecret(valeur)).toBe("ancien token");
    expect(needsReencrypt(valeur)).toBe(true);
  });
});

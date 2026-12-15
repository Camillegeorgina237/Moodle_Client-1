import fs from "node:fs";
import crypto from "node:crypto";
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import {
  createMediaReadStream,
  isEncryptedMedia,
  needsMediaReencrypt,
  readMediaFile,
  reencryptMediaFile,
  writeMediaFile,
  writeMediaStream,
} from "../../src/utils/mediaCrypto.js";
import { getSubKey } from "../../src/config/keys.js";
import { testPath } from "../helpers/db.js";

const EMAIL = "media@example.com";
const SECRET = Buffer.from("COPIE DE L'ELEVE : réponse confidentielle");

describe("D3 : fichiers de médias chiffrés (AES-256-GCM)", () => {
  it("écrit chiffré et relit le contenu exact", async () => {
    const file = testPath("media-test", "copie.txt");
    await writeMediaFile(EMAIL, file, SECRET);

    expect(isEncryptedMedia(file)).toBe(true);
    expect(fs.readFileSync(file).includes(SECRET)).toBe(false);
    expect((await readMediaFile(EMAIL, file)).equals(SECRET)).toBe(true);
  });

  it("chiffre un gros fichier en flux (téléchargement)", async () => {
    const big = crypto.randomBytes(3 * 1024 * 1024 + 17);
    const file = testPath("media-test", "gros.bin");
    await writeMediaStream(EMAIL, file, Readable.from([big.subarray(0, 1000), big.subarray(1000)]));
    expect((await readMediaFile(EMAIL, file)).equals(big)).toBe(true);
  });

  it("refuse un fichier modifié (tag GCM)", async () => {
    const file = testPath("media-test", "altere.txt");
    await writeMediaFile(EMAIL, file, SECRET);
    const bytes = fs.readFileSync(file);
    bytes[bytes.length - 20] = (bytes[bytes.length - 20] as number) ^ 1;
    fs.writeFileSync(file, bytes);
    await expect(readMediaFile(EMAIL, file)).rejects.toThrow();
  });

  it("un autre profil ne peut pas lire le fichier", async () => {
    const file = testPath("media-test", "prive.txt");
    await writeMediaFile(EMAIL, file, SECRET);
    await expect(readMediaFile("autre@example.com", file)).rejects.toThrow();
  });

  it("un ancien fichier en clair reste lisible puis est chiffré", async () => {
    const file = testPath("media-test", "ancien.pdf");
    fs.writeFileSync(file, SECRET);
    expect(needsMediaReencrypt(file)).toBe(true);
    expect((await readMediaFile(EMAIL, file)).equals(SECRET)).toBe(true);

    expect(await reencryptMediaFile(EMAIL, file)).toBe(true);
    expect(isEncryptedMedia(file)).toBe(true);
    expect(await reencryptMediaFile(EMAIL, file)).toBe(false); // déjà fait
    expect((await readMediaFile(EMAIL, file)).equals(SECRET)).toBe(true);
  });

  it("rotation : un fichier chiffré avec l'ancienne clé est rechiffré avec la clé active", async () => {
    const file = testPath("media-test", "rotation.txt");
    // Fichier au format MCMEDIA1 chiffré avec v2 (pas la clé active)
    const key = getSubKey(`media:${EMAIL}`, "v2") as Buffer;
    const iv = crypto.randomBytes(12);
    const header = Buffer.concat([Buffer.from("MCMEDIA1"), Buffer.from([2]), Buffer.from("v2"), iv]);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv).setAAD(header);
    const body = Buffer.concat([cipher.update(SECRET), cipher.final()]);
    fs.writeFileSync(file, Buffer.concat([header, body, cipher.getAuthTag()]));

    expect((await readMediaFile(EMAIL, file)).equals(SECRET)).toBe(true);
    expect(needsMediaReencrypt(file)).toBe(true);
    await reencryptMediaFile(EMAIL, file);
    expect(needsMediaReencrypt(file)).toBe(false);
    expect((await readMediaFile(EMAIL, file)).equals(SECRET)).toBe(true);
  });

  it("le flux de lecture rend le même contenu", async () => {
    const file = testPath("media-test", "flux.txt");
    await writeMediaFile(EMAIL, file, SECRET);
    const chunks: Buffer[] = [];
    for await (const c of createMediaReadStream(EMAIL, file)) chunks.push(c as Buffer);
    expect(Buffer.concat(chunks).equals(SECRET)).toBe(true);
  });
});

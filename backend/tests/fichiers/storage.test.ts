import fs from "node:fs";
import path from "node:path";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import app from "../../src/app.js";
import { API_PREFIX } from "../../src/routes/index.js";
import { env } from "../../src/config/env.js";
import { getSafeUserFolderName, getUserMediaDir, resolveUserMediaDir, getLegacyUserMediaDir } from "../../src/utils/storage.js";
import { isEncryptedMedia, readMediaFile, writeMediaFile } from "../../src/utils/mediaCrypto.js";
import { migrateMediaFolders } from "../../src/scripts/migrate-media.js";
import { authHeader, createTestProfile, dbOf } from "../helpers/db.js";

const cwd = process.cwd();
afterEach(() => process.chdir(cwd));

describe("D2 : un dossier de médias unique par profil", () => {
  it("a.b@x.fr et a_b@x.fr n'ont plus le même dossier, et il est dans DATABASE_DIR", () => {
    expect(getSafeUserFolderName("a.b@x.fr")).not.toBe(getSafeUserFolderName("a_b@x.fr"));
    expect(getSafeUserFolderName("A.B@X.FR")).toBe(getSafeUserFolderName("a.b@x.fr"));
    expect(getUserMediaDir("a.b@x.fr").startsWith(path.join(env.DATABASE_DIR, "media"))).toBe(true);
  });

  it("GET /files/:id/serve déchiffre le fichier du profil", async () => {
    const p = await createTestProfile();
    const file = await dbOf(p).localFile.create({
      data: { filename: "sujet.pdf", mimeType: "application/pdf", localPath: "file_1_sujet.pdf" },
    });
    await writeMediaFile(p.email, path.join(getUserMediaDir(p.email), "file_1_sujet.pdf"), Buffer.from("%PDF sujet"));

    const res = await request(app).get(`${API_PREFIX}/files/${file.id}/serve`).set(authHeader(p)).buffer(true);
    expect(res.status).toBe(200);
    expect(Buffer.from(res.body).toString()).toBe("%PDF sujet");
  });
});

describe("Migration des anciens dossiers de médias", () => {
  it("dossier partagé : chaque profil ne reçoit que ses fichiers, tout est chiffré", async () => {
    // Les anciens dossiers étaient relatifs au dossier de lancement : on se place dans le dossier de test
    process.chdir(env.DATABASE_DIR);
    const alice = await createTestProfile({ email: "a.b@legacy.fr" });
    const bob = await createTestProfile({ email: "a_b@legacy.fr" });
    const legacy = getLegacyUserMediaDir(alice.email);
    expect(getLegacyUserMediaDir(bob.email)).toBe(legacy); // l'ancien bug

    fs.mkdirSync(path.join(legacy, "submissions"), { recursive: true });
    fs.writeFileSync(path.join(legacy, "submissions", "sub_alice.txt"), "copie alice");
    fs.writeFileSync(path.join(legacy, "submissions", "sub_bob.txt"), "copie bob");
    fs.writeFileSync(path.join(legacy, "file_1_commun.pdf"), "qui ?");
    await dbOf(alice).localFile.createMany({
      data: [
        { filename: "a", localPath: "submissions/sub_alice.txt" },
        { filename: "c", localPath: "file_1_commun.pdf" },
      ],
    });
    await dbOf(bob).localFile.createMany({
      data: [
        { filename: "b", localPath: "submissions/sub_bob.txt" },
        { filename: "c", localPath: "file_1_commun.pdf" },
      ],
    });

    const result = await migrateMediaFolders([alice, bob]);
    expect(result.failed).toBe(0);

    const aliceDir = resolveUserMediaDir(alice.email);
    const bobDir = resolveUserMediaDir(bob.email);
    const aliceCopy = path.join(aliceDir, "submissions", "sub_alice.txt");
    expect((await readMediaFile(alice.email, aliceCopy)).toString()).toBe("copie alice");
    expect(isEncryptedMedia(aliceCopy)).toBe(true);
    expect(fs.existsSync(path.join(aliceDir, "submissions", "sub_bob.txt"))).toBe(false);
    expect((await readMediaFile(bob.email, path.join(bobDir, "submissions", "sub_bob.txt"))).toString()).toBe("copie bob");
    // Référencé par les deux profils : donné à aucun, sera retéléchargé depuis Moodle
    expect(fs.existsSync(path.join(aliceDir, "file_1_commun.pdf"))).toBe(false);
    expect(fs.existsSync(path.join(bobDir, "file_1_commun.pdf"))).toBe(false);
    // L'ancien dossier partagé est gardé pour vérification
    expect(fs.existsSync(legacy)).toBe(true);
  });

  it("dossier d'un seul profil : déplacé puis chiffré", async () => {
    process.chdir(env.DATABASE_DIR);
    const p = await createTestProfile({ email: "seul@legacy.fr" });
    const legacy = getLegacyUserMediaDir(p.email);
    fs.mkdirSync(legacy, { recursive: true });
    fs.writeFileSync(path.join(legacy, "image.png"), "png");

    await migrateMediaFolders([p]);
    const moved = path.join(resolveUserMediaDir(p.email), "image.png");
    expect(fs.existsSync(legacy)).toBe(false);
    expect(isEncryptedMedia(moved)).toBe(true);
    expect((await readMediaFile(p.email, moved)).toString()).toBe("png");
  });
});

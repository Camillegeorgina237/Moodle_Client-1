import fs from "node:fs";
import path from "node:path";
import request from "supertest";
import { describe, expect, it } from "vitest";
import app from "../../src/app.js";
import { API_PREFIX } from "../../src/routes/index.js";
import { masterDb } from "../../src/config/db.js";
import { getUserMediaDir } from "../../src/utils/storage.js";
import { writeMediaFile } from "../../src/utils/mediaCrypto.js";
import { authHeader, createTestProfile } from "../helpers/db.js";
import { beginProfileDeletion, endProfileDeletion } from "../../src/controllers/sync.controller.js";
import { removeOrphanProfileFiles } from "../../src/services/auth.service.js";

const del = (token: { Authorization: string }, body?: object) =>
  request(app).delete(`${API_PREFIX}/auth/me`).set(token).send(body ?? {});

describe("DELETE /auth/me : suppression du profil local", () => {
  it("400 sans mot de passe, 400 avec un mauvais mot de passe, rien n'est supprimé", async () => {
    const p = await createTestProfile();
    expect((await del(authHeader(p))).status).toBe(400);
    expect((await del(authHeader(p), { clientPassword: "faux" })).status).toBe(400);
    expect(await masterDb.profile.findUnique({ where: { email: p.email } })).not.toBeNull();
    expect(fs.existsSync(path.resolve(p.dbPath))).toBe(true);
  });

  it("401 sans token", async () => {
    const res = await request(app).delete(`${API_PREFIX}/auth/me`).send({ clientPassword: "x" });
    expect(res.status).toBe(401);
  });

  it("204 : supprime l'entrée master.db, la base et les médias ; l'ancien token est refusé", async () => {
    const p = await createTestProfile();
    const mediaDir = getUserMediaDir(p.email);
    await writeMediaFile(p.email, path.join(mediaDir, "submissions", "copie.txt"), Buffer.from("copie"));
    const dbFile = path.resolve(p.dbPath);

    const res = await del(authHeader(p), { clientPassword: p.password });
    expect(res.status).toBe(204);

    expect(await masterDb.profile.findUnique({ where: { email: p.email } })).toBeNull();
    for (const f of [dbFile, `${dbFile}-wal`, `${dbFile}-shm`, mediaDir]) {
      expect(fs.existsSync(f)).toBe(false);
    }
    expect((await request(app).get(`${API_PREFIX}/auth/me`).set(authHeader(p))).status).toBe(401);
  });

  it("ne touche pas aux autres profils", async () => {
    const a = await createTestProfile();
    const b = await createTestProfile();
    expect((await del(authHeader(a), { clientPassword: a.password })).status).toBe(204);
    expect((await request(app).get(`${API_PREFIX}/auth/me`).set(authHeader(b))).status).toBe(200);
  });

  it("aucune synchro ne peut démarrer pendant la suppression (409)", async () => {
    const p = await createTestProfile();
    expect(beginProfileDeletion(p.email)).toBe(true);
    try {
      const res = await request(app).post(`${API_PREFIX}/sync/start`).set(authHeader(p)).send({});
      expect(res.status).toBe(409);
    } finally {
      endProfileDeletion(p.email);
    }
  });

  it("fichiers orphelins d'un profil supprimé : effacés à la recréation", async () => {
    const p = await createTestProfile();
    const mediaDir = getUserMediaDir(p.email);
    await writeMediaFile(p.email, path.join(mediaDir, "reste.txt"), Buffer.from("reste"));
    // Comme si le serveur s'était arrêté juste après la suppression de l'entrée master.db
    await masterDb.profile.delete({ where: { email: p.email } });
    const dbFile = path.resolve(p.dbPath);
    expect(fs.existsSync(dbFile)).toBe(true);

    expect(removeOrphanProfileFiles(p.email, p.dbPath)).toBe(true);
    expect(fs.existsSync(dbFile)).toBe(false);
    expect(fs.existsSync(mediaDir)).toBe(false);
  });
});

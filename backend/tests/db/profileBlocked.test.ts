import fs from "node:fs";
import path from "node:path";
import request from "supertest";
import { describe, expect, it } from "vitest";
import app from "../../src/app.js";
import { API_PREFIX } from "../../src/routes/index.js";
import { closeUserDb } from "../../src/config/db.js";
import { migrateAllUserDbs } from "../../src/scripts/migrate-user.js";
import { authHeader, createTestProfile } from "../helpers/db.js";

describe("D7 : un profil dont la base est illisible est bloqué, les autres continuent", () => {
  it("503 PROFILE_DB_UNAVAILABLE sur l'API et au login, profil sain inchangé", async () => {
    const ok = await createTestProfile();
    const broken = await createTestProfile();

    // Base du profil remplacée par des octets sans sens (fichier corrompu ou clé perdue)
    await closeUserDb(broken.email);
    const file = path.resolve(broken.dbPath);
    for (const f of [file, `${file}-wal`, `${file}-shm`]) fs.rmSync(f, { force: true });
    fs.writeFileSync(file, Buffer.alloc(8192, 9));

    const result = await migrateAllUserDbs([
      { email: ok.email, dbPath: ok.dbPath },
      { email: broken.email, dbPath: broken.dbPath },
    ]);
    expect(result.migrated).toBe(1);
    expect(result.failed).toEqual([broken.dbPath]);

    const api = await request(app).get(`${API_PREFIX}/auth/me`).set(authHeader(broken));
    expect(api.status).toBe(503);
    expect(api.body.code).toBe("PROFILE_DB_UNAVAILABLE");

    const login = await request(app)
      .post(`${API_PREFIX}/auth/login`)
      .send({ username: broken.username, clientPassword: broken.password });
    expect(login.status).toBe(503);

    const healthy = await request(app).get(`${API_PREFIX}/auth/me`).set(authHeader(ok));
    expect(healthy.status).toBe(200);
  });
});

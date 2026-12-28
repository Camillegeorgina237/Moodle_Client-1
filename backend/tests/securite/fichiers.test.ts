import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "../../src/config/env.js";
import { getUserMediaDir } from "../../src/utils/storage.js";
import { apiAs, createAssignment, createCourse } from "../helpers/api.js";
import { createTestProfile, dbOf } from "../helpers/db.js";

afterEach(() => vi.unstubAllGlobals());

const NOMS_DANGEREUX = ["../../../evasion.pdf", "..\\..\\evasion.pdf", "/etc/evasion.pdf", "C:\\Windows\\evasion.pdf"];

const fichiersEvasion = (): string[] =>
  (fs.readdirSync(env.DATABASE_DIR, { recursive: true }) as string[])
    .map((f) => path.join(env.DATABASE_DIR, f))
    .filter((f) => f.includes("evasion"));

/** Fait l'action, puis renvoie les fichiers créés ailleurs que dans le dossier du profil */
const creesHorsDuDossier = async (email: string, action: () => Promise<void>): Promise<string[]> => {
  const avant = new Set(fichiersEvasion());
  await action();
  const dossier = getUserMediaDir(email) + path.sep;
  return fichiersEvasion().filter((f) => !avant.has(f) && !f.startsWith(dossier));
};

describe("Noms de fichiers dangereux", () => {
  it.each(NOMS_DANGEREUX)("dépôt d'un devoir nommé %s : reste dans le dossier du profil", async (filename) => {
    const p = await createTestProfile();
    const devoir = await createAssignment(p, (await createCourse(p)).id);
    const dehors = await creesHorsDuDossier(p.email, async () => {
      const res = await apiAs(p, "put", `/assignments/${devoir.id}/draft`)
        .attach("files", Buffer.from("%PDF"), { filename, contentType: "application/pdf" });
      expect(res.status).toBe(200);
    });
    expect(dehors).toEqual([]);
    const { localPath } = await dbOf(p).localFile.findFirstOrThrow();
    expect(localPath).toMatch(/^submissions\/[A-Za-z0-9._-]+$/);
    expect(fs.existsSync(path.join(getUserMediaDir(p.email), localPath!))).toBe(true);
  });

  it.each(NOMS_DANGEREUX)("fichier Moodle nommé %s : téléchargé dans le dossier du profil", async (filename) => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("contenu")));
    const p = await createTestProfile();
    const f = await dbOf(p).localFile.create({ data: { filename, moodleUrl: "http://moodle.test/pluginfile.php/1/a.pdf" } });
    const dehors = await creesHorsDuDossier(p.email, async () => {
      expect((await apiAs(p, "post", `/files/${f.id}/download`)).status).toBe(201);
    });
    expect(dehors).toEqual([]);
    const { localPath } = await dbOf(p).localFile.findUniqueOrThrow({ where: { id: f.id } });
    expect(localPath).toMatch(/^file_\d+_[A-Za-z0-9._-]+$/);
  });

  it("un nom de fichier ne peut pas ajouter d'en-tête à la réponse", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("contenu")));
    const p = await createTestProfile();
    const f = await dbOf(p).localFile.create({
      data: { filename: 'a"\r\nSet-Cookie: pirate=1\r\n.pdf', mimeType: "application/pdf", moodleUrl: "http://moodle.test/pluginfile.php/1/b.pdf" },
    });
    await apiAs(p, "post", `/files/${f.id}/download`);
    const res = await apiAs(p, "get", `/files/${f.id}/serve`);
    expect(res.status).toBe(200);
    expect(res.headers).not.toHaveProperty("set-cookie");
  });
});

describe("Token Moodle et téléchargements", () => {
  const telecharger = async (moodleUrl: string) => {
    const fetchMock = vi.fn(async (_url: string | URL) => new Response("contenu"));
    vi.stubGlobal("fetch", fetchMock);
    const p = await createTestProfile();
    const f = await dbOf(p).localFile.create({ data: { filename: "a.pdf", moodleUrl } });
    const res = await apiAs(p, "post", `/files/${f.id}/download`);
    return { res, adresses: fetchMock.mock.calls.map(([url]) => String(url)) };
  };

  it("une adresse de fichier recopiée d'un autre serveur est ramenée sur Moodle", async () => {
    const { adresses } = await telecharger("http://pirate.test/webservice/pluginfile.php/1/a.pdf");
    expect(adresses).toHaveLength(1);
    expect(adresses[0]).toBe("http://moodle.test/webservice/pluginfile.php/1/a.pdf?token=test-moodle-token");
  });

  it("n'est jamais envoyé à un autre serveur que Moodle", async () => {
    for (const url of ["http://pirate.test/a.pdf", "http://moodle.test.pirate.test/a.pdf", "http://moodle.test@pirate.test/a.pdf", "http://moodle.test:8080/a.pdf"]) {
      const { adresses } = await telecharger(url);
      expect(adresses).toHaveLength(1);
      expect(adresses[0]).not.toContain("test-moodle-token");
    }
  });

  it("un échec interne ne montre pas le détail de l'erreur", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("EACCES: /home/serveur/data/media"); }));
    const p = await createTestProfile();
    const f = await dbOf(p).localFile.create({ data: { filename: "a.pdf", moodleUrl: "http://moodle.test/pluginfile.php/1/d.pdf" } });
    const res = await apiAs(p, "post", `/files/${f.id}/download`);
    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).not.toContain("/home/serveur");
  });

  it("n'apparaît pas dans la réponse quand le téléchargement échoue", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("refusé", { status: 403 })));
    const p = await createTestProfile();
    const f = await dbOf(p).localFile.create({ data: { filename: "a.pdf", moodleUrl: "http://moodle.test/pluginfile.php/1/c.pdf" } });
    const res = await apiAs(p, "post", `/files/${f.id}/download`);
    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).not.toContain("test-moodle-token");
  });
});

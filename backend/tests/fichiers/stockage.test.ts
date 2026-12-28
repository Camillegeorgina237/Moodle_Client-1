import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { apiAs, createAssignment, createCourse } from "../helpers/api.js";
import { createTestProfile, dbOf, type TestProfile } from "../helpers/db.js";
import { getUserMediaDir } from "../../src/utils/storage.js";

let n = 0;
/** Fichier de cours téléchargé : métadonnée + contenu de `bytes` octets sur le disque */
const fichierTelecharge = async (p: TestProfile, courseId: number, bytes: number, extra: object = {}) => {
  const db = dbOf(p);
  const module = await db.module.create({ data: { courseId, name: `Ressource ${++n}`, modType: "resource" } });
  const res = await db.fileResource.create({ data: { moduleId: module.id, name: module.name } });
  const localPath = `file_test_${n}.pdf`;
  fs.writeFileSync(path.join(getUserMediaDir(p.email), localPath), Buffer.alloc(bytes));
  return db.localFile.create({
    data: { filename: `cours${n}.pdf`, moodleUrl: `https://moodle.test/f/${n}`, localPath, fileResourceId: res.id, ...extra },
  });
};

const existe = (p: TestProfile, localPath: string) => fs.existsSync(path.join(getUserMediaDir(p.email), localPath));

describe("Stockage hors ligne", () => {
  it("compte la place par cours, le plus gros d'abord", async () => {
    const p = await createTestProfile();
    const algo = await createCourse(p, "Algorithmique");
    const reseaux = await createCourse(p, "Réseaux");
    await fichierTelecharge(p, algo.id, 1000);
    await fichierTelecharge(p, reseaux.id, 3000);
    await fichierTelecharge(p, reseaux.id, 2000);
    // Pas téléchargé : ne compte pas
    await dbOf(p).localFile.create({ data: { filename: "absent.pdf", moodleUrl: "https://moodle.test/x" } });

    const { status, body } = await apiAs(p, "get", "/files/storage");
    expect(status).toBe(200);
    expect(body).toMatchObject({ totalBytes: 6000, totalFiles: 3, removableBytes: 6000 });
    expect(body.courses.map((c: { title: string; bytes: number; files: number }) => [c.title, c.bytes, c.files]))
      .toEqual([["Réseaux", 5000, 2], ["Algorithmique", 1000, 1]]);
  });

  it("retire un fichier : supprimé du disque, toujours listé « sur Moodle »", async () => {
    const p = await createTestProfile();
    const c = await createCourse(p);
    const f = await fichierTelecharge(p, c.id, 500);

    const res = await apiAs(p, "delete", `/files/${f.id}/local`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ freedBytes: 500, file: { id: f.id, isDownloaded: false, localPath: null } });
    expect(existe(p, f.localPath!)).toBe(false);
    expect(await dbOf(p).localFile.count()).toBe(1);
    expect((await apiAs(p, "get", "/files/storage")).body.totalBytes).toBe(0);
  });

  it("protège les fichiers rendus et ceux qui ne viennent pas de Moodle", async () => {
    const p = await createTestProfile();
    const c = await createCourse(p);
    const devoir = await createAssignment(p, c.id);
    const copie = await dbOf(p).assignmentSubmission.create({ data: { assignmentId: devoir.id, moodleUserId: 7 } });
    const rendu = await fichierTelecharge(p, c.id, 100, { fileResourceId: null, submissionId: copie.id });
    const local = await fichierTelecharge(p, c.id, 100, { moodleUrl: null, sync_status: "PENDING_PUSH" });

    for (const f of [rendu, local]) {
      expect((await apiAs(p, "delete", `/files/${f.id}/local`)).status).toBe(409);
      expect(existe(p, f.localPath!)).toBe(true);
    }
    const { body } = await apiAs(p, "get", "/files/storage");
    expect(body).toMatchObject({ totalBytes: 200, removableBytes: 0 });
    expect(body.courses[0]).toMatchObject({ courseId: c.id, files: 2, removableFiles: 0 });
  });

  it("libère un cours entier sans toucher aux fichiers protégés ni aux autres cours", async () => {
    const p = await createTestProfile();
    const c = await createCourse(p, "Cours à vider");
    const autre = await createCourse(p, "Autre");
    const a = await fichierTelecharge(p, c.id, 700);
    const b = await fichierTelecharge(p, c.id, 300);
    const protege = await fichierTelecharge(p, c.id, 50, { moodleUrl: null, sync_status: "PENDING_PUSH" });
    const ailleurs = await fichierTelecharge(p, autre.id, 900);

    const res = await apiAs(p, "post", "/files/free-space").send({ courseId: c.id });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ freedBytes: 1000, removed: 2, removedIds: [a.id, b.id], kept: 1 });
    expect([a, b].map((f) => existe(p, f.localPath!))).toEqual([false, false]);
    expect(existe(p, protege.localPath!)).toBe(true);
    expect(existe(p, ailleurs.localPath!)).toBe(true);
  });

  it("valide les entrées et isole les profils", async () => {
    const alice = await createTestProfile();
    const bob = await createTestProfile();
    const c = await createCourse(alice);
    const f = await fichierTelecharge(alice, c.id, 100);

    expect((await apiAs(alice, "post", "/files/free-space").send({})).status).toBe(400);
    expect((await apiAs(alice, "post", "/files/free-space").send({ courseId: 999 })).status).toBe(404);
    expect((await apiAs(alice, "delete", "/files/abc/local")).status).toBe(400);
    // Bob a sa propre base : le fichier d'Alice n'existe pas pour lui
    expect((await apiAs(bob, "delete", `/files/${f.id}/local`)).status).toBe(404);
    expect((await apiAs(bob, "get", "/files/storage")).body.totalBytes).toBe(0);
    expect(existe(alice, f.localPath!)).toBe(true);
  });
});

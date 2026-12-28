import { describe, expect, it } from "vitest";
import { apiAs, createCourse } from "../helpers/api.js";
import { createTestProfile, dbOf, type TestProfile } from "../helpers/db.js";

/** Un cours avec deux fichiers (un PDF téléchargé, une vidéo pas encore téléchargée) */
const fichiers = async (p: TestProfile) => {
  const course = await createCourse(p, "Analyse numérique");
  const db = dbOf(p);
  const module = await db.module.create({ data: { courseId: course.id, name: "Cours", modType: "resource" } });
  const ressource = await db.fileResource.create({ data: { moduleId: module.id, name: "Cours" } });
  const pdf = await db.localFile.create({ data: { filename: "chapitre-1.pdf", mimeType: "application/pdf", localPath: "x.pdf", fileResourceId: ressource.id } });
  const video = await db.localFile.create({ data: { filename: "seance-3.mp4", mimeType: "video/mp4", fileResourceId: ressource.id } });
  return { course, pdf, video };
};

describe("Reprendre là où on s'était arrêté", () => {
  it("garde la page atteinte et la renvoie avec le cours", async () => {
    const p = await createTestProfile();
    const { course, pdf } = await fichiers(p);

    const vierge = await apiAs(p, "get", `/reading/files/${pdf.id}`);
    expect(vierge.body.reading).toMatchObject({ filename: "chapitre-1.pdf", position: null, downloaded: true, courseId: course.id, courseTitle: "Analyse numérique" });

    await apiAs(p, "put", `/reading/files/${pdf.id}`).send({ position: 12, total: 40 });
    const lu = await apiAs(p, "get", `/reading/files/${pdf.id}`);
    expect(lu.body.reading).toMatchObject({ position: 12, total: 40 });
  });

  it("liste les fichiers récents, le dernier ouvert d'abord, et permet d'en retirer", async () => {
    const p = await createTestProfile();
    const { pdf, video } = await fichiers(p);
    await apiAs(p, "put", `/reading/files/${pdf.id}`).send({ position: 3, total: 40 });
    await new Promise((r) => setTimeout(r, 15));
    await apiAs(p, "put", `/reading/files/${video.id}`).send({ position: 754.5, total: 2700 });

    const recents = await apiAs(p, "get", "/reading/recent");
    expect(recents.body.recent.map((r: { filename: string }) => r.filename)).toEqual(["seance-3.mp4", "chapitre-1.pdf"]);
    expect(recents.body.recent[0]).toMatchObject({ position: 754.5, downloaded: false });

    // Rouvrir sans position : remonte en tête, garde la page
    await apiAs(p, "put", `/reading/files/${pdf.id}`).send({});
    const apres = await apiAs(p, "get", "/reading/recent?limit=1");
    expect(apres.body.recent).toEqual([expect.objectContaining({ filename: "chapitre-1.pdf", position: 3 })]);

    expect((await apiAs(p, "delete", `/reading/files/${pdf.id}`)).status).toBe(204);
    expect((await apiAs(p, "get", "/reading/recent")).body.recent).toHaveLength(1);
  });

  it("valide les entrées ; la position disparaît avec le fichier", async () => {
    const p = await createTestProfile();
    const { pdf } = await fichiers(p);
    expect((await apiAs(p, "put", `/reading/files/${pdf.id}`).send({ position: -1 })).status).toBe(400);
    expect((await apiAs(p, "put", `/reading/files/${pdf.id}`).send({ position: "12" })).status).toBe(400);
    expect((await apiAs(p, "put", `/reading/files/${pdf.id}`).send({ total: 0 })).status).toBe(400);
    expect((await apiAs(p, "put", "/reading/files/9999").send({ position: 1 })).status).toBe(404);
    expect((await apiAs(p, "get", "/reading/recent?limit=abc")).status).toBe(400);

    await apiAs(p, "put", `/reading/files/${pdf.id}`).send({ position: 2 });
    await dbOf(p).localFile.delete({ where: { id: pdf.id } });
    expect((await apiAs(p, "get", "/reading/recent")).body.recent).toEqual([]);
  });

  it("chaque profil a ses propres positions", async () => {
    const a = await createTestProfile();
    const b = await createTestProfile();
    const { pdf } = await fichiers(a);
    await apiAs(a, "put", `/reading/files/${pdf.id}`).send({ position: 5 });
    expect((await apiAs(b, "get", "/reading/recent")).body.recent).toEqual([]);
  });
});

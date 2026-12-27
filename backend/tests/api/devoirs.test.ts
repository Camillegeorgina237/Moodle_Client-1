import path from "node:path";
import { describe, expect, it } from "vitest";
import { isEncryptedMedia, readMediaFile } from "../../src/utils/mediaCrypto.js";
import { getUserMediaDir } from "../../src/utils/storage.js";
import { apiAs, createAssignment, createCourse } from "../helpers/api.js";
import { createTestProfile, dbOf } from "../helpers/db.js";

const setup = async (options: Parameters<typeof createAssignment>[2] = {}) => {
  const p = await createTestProfile();
  const course = await createCourse(p);
  const devoir = await createAssignment(p, course.id, options);
  return {
    p,
    devoir,
    draft: (text: string) => apiAs(p, "put", `/assignments/${devoir.id}/draft`).field("text", text),
    submit: () => apiAs(p, "post", `/assignments/${devoir.id}/submit`),
  };
};

describe("Brouillon d'un devoir", () => {
  it("s'enregistre hors ligne et se modifie sans créer de doublon", async () => {
    const { p, draft } = await setup();
    const premier = await draft("Première version");
    expect(premier.status).toBe(200);
    expect(premier.body.submission).toMatchObject({ state: "DRAFT", sync_status: "PENDING_PUSH" });

    await draft("Deuxième version");
    const copies = await dbOf(p).assignmentSubmission.findMany();
    expect(copies).toHaveLength(1);
    expect(copies[0]?.submissionText).toBe("Deuxième version");
  });

  it("chiffre les fichiers déposés sur le disque", async () => {
    const { p, draft } = await setup();
    const res = await draft("").attach("files", Buffer.from("contenu secret"), "mon rapport.pdf");
    expect(res.status).toBe(200);

    const fichier = await dbOf(p).localFile.findFirstOrThrow();
    expect(fichier).toMatchObject({ filename: "mon rapport.pdf", sync_status: "PENDING_PUSH" });
    const absolu = path.join(getUserMediaDir(p.email), String(fichier.localPath));
    expect(isEncryptedMedia(absolu)).toBe(true);
    expect((await readMediaFile(p.email, absolu)).toString()).toBe("contenu secret");
  });

  it("respecte la limite de mots, le nombre et la taille des fichiers", async () => {
    const { p, draft } = await setup({ requiresText: true, wordLimit: 3, maxFiles: 1, maxFileSize: 10 });
    expect((await draft("un deux trois quatre")).status).toBe(400);
    expect((await draft("ok").attach("files", Buffer.from("a"), "a.txt").attach("files", Buffer.from("b"), "b.txt")).status).toBe(400);
    expect((await draft("ok").attach("files", Buffer.alloc(11), "gros.txt")).status).toBe(400);
    expect(await dbOf(p).assignmentSubmission.count()).toBe(0);
    expect((await draft("un deux trois")).status).toBe(200);
  });

  it("404 si le devoir n'existe pas, 400 si l'identifiant est invalide", async () => {
    const { p } = await setup();
    expect((await apiAs(p, "put", "/assignments/999/draft").field("text", "x")).status).toBe(404);
    expect((await apiAs(p, "put", "/assignments/abc/draft").field("text", "x")).status).toBe(400);
  });
});

describe("Remise d'un devoir", () => {
  it("verrouille la copie : ni modification ni seconde remise", async () => {
    const { p, draft, submit } = await setup();
    await draft("Ma réponse");
    const res = await submit();
    expect(res.status).toBe(200);
    expect(res.body.submission).toMatchObject({ state: "SUBMITTED", sync_status: "PENDING_PUSH" });

    expect((await draft("Trop tard")).status).toBe(403);
    expect((await submit()).status).toBe(409);
    expect((await dbOf(p).assignmentSubmission.findFirstOrThrow()).submissionText).toBe("Ma réponse");
  });

  it("refuse une remise sans brouillon, sans texte ou sans fichier obligatoire", async () => {
    const vide = await setup();
    expect((await vide.submit()).status).toBe(400);

    const texte = await setup({ requiresText: true });
    await texte.draft("   ");
    expect((await texte.submit()).status).toBe(400);

    const fichier = await setup({ requiresFile: true });
    await fichier.draft("du texte seulement");
    expect((await fichier.submit()).status).toBe(400);
    await fichier.draft("").attach("files", Buffer.from("x"), "x.txt");
    expect((await fichier.submit()).status).toBe(200);
  });

  it("ne remplace jamais une copie déjà notée", async () => {
    const { p, devoir, draft, submit } = await setup();
    await draft("Ma réponse");
    await dbOf(p).assignmentSubmission.updateMany({ data: { state: "GRADED", grade: 15 } });
    expect((await draft("Autre")).status).toBe(403);
    expect((await submit()).status).toBe(409);
    expect(await dbOf(p).assignmentSubmission.findFirstOrThrow({ where: { assignmentId: devoir.id } }))
      .toMatchObject({ state: "GRADED", grade: 15, submissionText: "Ma réponse" });
  });
});

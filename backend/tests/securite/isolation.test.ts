import path from "node:path";
import { describe, expect, it } from "vitest";
import { getUserMediaDir } from "../../src/utils/storage.js";
import { writeMediaFile } from "../../src/utils/mediaCrypto.js";
import { apiAs, createAssignment, createCourse } from "../helpers/api.js";
import { createTestProfile, dbOf } from "../helpers/db.js";

// Chaque profil a sa base : un même numéro désigne des données différentes selon le profil.
describe("Un profil n'atteint pas les données d'un autre", () => {
  it("fichiers : ni la liste, ni le contenu, ni la suppression", async () => {
    const victime = await createTestProfile();
    const attaquant = await createTestProfile({ role: "ADMIN" });
    const fichier = await dbOf(victime).localFile.create({
      data: { filename: "releve.pdf", mimeType: "application/pdf", localPath: "file_1_releve.pdf", moodleUrl: "http://moodle.test/pluginfile.php/1/releve.pdf", sync_status: "SYNCED" },
    });
    await writeMediaFile(victime.email, path.join(getUserMediaDir(victime.email), "file_1_releve.pdf"), Buffer.from("prive"));

    expect((await apiAs(attaquant, "get", "/files")).body.files).toEqual([]);
    expect((await apiAs(attaquant, "get", `/files/${fichier.id}/serve`)).status).toBe(404);
    expect((await apiAs(attaquant, "post", `/files/${fichier.id}/download`)).status).toBe(404);
    expect((await apiAs(attaquant, "delete", `/files/${fichier.id}/local`)).status).toBe(404);
    expect((await apiAs(victime, "get", `/files/${fichier.id}/serve`)).status).toBe(200);
  });

  it("devoirs, notes et calendrier : introuvables, et rien n'est modifié", async () => {
    const victime = await createTestProfile();
    const attaquant = await createTestProfile({ role: "TEACHER" });
    const db = dbOf(victime);
    const devoir = await createAssignment(victime, (await createCourse(victime)).id);
    const copie = await db.assignmentSubmission.create({
      data: { assignmentId: devoir.id, submissionText: "ma réponse", state: "DRAFT" },
    });
    const { body } = await apiAs(victime, "post", "/events").send({ name: "Privé", timeStart: 1_800_000_000 });

    expect((await apiAs(attaquant, "put", `/assignments/${devoir.id}/draft`).field("text", "pirate")).status).toBe(404);
    expect((await apiAs(attaquant, "post", `/assignments/${devoir.id}/submit`)).status).toBe(404);
    expect((await apiAs(attaquant, "put", `/submissions/${copie.id}/grade`).send({ grade: 0 })).status).toBe(404);
    expect((await apiAs(attaquant, "put", `/events/${body.event.id}`).send({ name: "Pirate" })).status).toBe(404);
    expect((await apiAs(attaquant, "delete", `/events/${body.event.id}`)).status).toBe(404);

    expect(await db.assignmentSubmission.findUniqueOrThrow({ where: { id: copie.id } }))
      .toMatchObject({ submissionText: "ma réponse", state: "DRAFT", grade: null });
    expect((await db.calendarEvent.findFirstOrThrow()).name).toBe("Privé");
  });

  it("synchronisation : la progression d'un autre profil est introuvable", async () => {
    const victime = await createTestProfile();
    const attaquant = await createTestProfile();
    const { body, status } = await apiAs(victime, "post", "/sync/start");
    expect(status).toBe(202);
    const refus = await apiAs(attaquant, "get", `/sync/${body.syncId}/progress`);
    expect(refus.status).toBe(404);
    // Même réponse que pour un identifiant inventé : on n'apprend pas qu'elle existe
    expect(refus.body).toEqual((await apiAs(attaquant, "get", "/sync/inconnu/progress")).body);
    expect((await apiAs(attaquant, "get", "/sync/status")).body).toEqual({ running: false, syncId: null });
    // Attend la fin de la synchro (le flux se ferme) avant la fermeture des bases
    expect((await apiAs(victime, "get", `/sync/${body.syncId}/progress`)).status).toBe(200);
  });
});

describe("Champs ajoutés à la main dans une requête", () => {
  it("PATCH /auth/me ne change que le nom, jamais le rôle ni les identifiants", async () => {
    const p = await createTestProfile({ role: "STUDENT" });
    const avant = await dbOf(p).localUser.findFirstOrThrow();
    const res = await apiAs(p, "patch", "/auth/me").send({
      name: "Nouveau", role: "ADMIN", email: "admin@ecole.fr", moodleUserId: 1, tokenVersion: 99, clientPasswordHash: "x",
    });
    expect(res.status).toBe(200);
    const apres = await dbOf(p).localUser.findFirstOrThrow();
    for (const champ of ["role", "email", "moodleUserId", "tokenVersion", "clientPasswordHash", "moodleToken"] as const) {
      expect(apres[champ]).toBe(avant[champ]);
    }
    expect((await apiAs(p, "post", "/courses").send({ title: "Pirate" })).status).toBe(403);
  });

  it("un étudiant ne se note pas en envoyant une note avec son brouillon", async () => {
    const p = await createTestProfile();
    const devoir = await createAssignment(p, (await createCourse(p)).id);
    const res = await apiAs(p, "put", `/assignments/${devoir.id}/draft`)
      .field("text", "réponse").field("grade", "20").field("state", "GRADED");
    expect(res.status).toBe(200);
    expect(await dbOf(p).assignmentSubmission.findFirstOrThrow()).toMatchObject({ grade: null, state: "DRAFT" });
  });
});

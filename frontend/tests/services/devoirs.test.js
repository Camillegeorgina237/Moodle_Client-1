import { describe, expect, it, vi } from "vitest";
import {
  buildSubmissionText,
  getAllAssignments,
  getStudentSubmissionStatus,
  getTeacherAssignments,
  groupAssignmentsByCourse,
  isStudentTodo,
  isTeacherAssignmentTermine,
  parseSubmissionText,
  saveStudentDraft,
  submitAssignmentComplete,
} from "@/services/assignments.service";
import { gradeSubmission } from "@/services/grading.service";
import { mockApi, status } from "../helpers/api";

const HIER = Math.floor(Date.now() / 1000) - 86_400;
const DEMAIN = HIER + 2 * 86_400;

describe("Statut d'un devoir pour l'étudiant", () => {
  it.each([
    [null, "NOT_SENT", true],
    [{ state: "DRAFT" }, "DRAFT", true],
    [{ state: "SUBMITTED" }, "SUBMITTED", false],
    [{ state: "GRADED", grade: 12 }, "GRADED", false],
    [{ state: "SUBMITTED", grade: 0 }, "GRADED", false], // 0 est une vraie note
  ])("copie %j → %s", (submission, attendu, aFaire) => {
    expect(getStudentSubmissionStatus({ submission })).toBe(attendu);
    expect(isStudentTodo({ submission })).toBe(aFaire);
  });
});

describe("Devoir terminé pour l'enseignant", () => {
  it.each([
    ["échéance passée, tout est corrigé", { dueDate: HIER, submittedCount: 2, gradedCount: 2 }, true],
    ["échéance passée, une copie à corriger", { dueDate: HIER, submittedCount: 2, gradedCount: 1 }, false],
    ["échéance à venir", { dueDate: DEMAIN, submittedCount: 2, gradedCount: 2 }, false],
    ["sans échéance, rien de remis", { submittedCount: 0, gradedCount: 0 }, false],
    ["sans échéance, tout est corrigé", { submittedCount: 1, gradedCount: 1 }, true],
  ])("%s", (_cas, devoir, attendu) => {
    expect(isTeacherAssignmentTermine(devoir)).toBe(attendu);
  });
});

describe("Texte de la remise", () => {
  it.each([["Réponse", "Remarque"], ["Réponse", ""], ["", ""]])("réponse %j et remarque %j se relisent", (body, remark) => {
    expect(parseSubmissionText(buildSubmissionText(body, remark))).toEqual({ body, remark });
  });
});

describe("Liste des devoirs", () => {
  const cours = { courses: [{ id: 1, title: "Réseaux" }, { id: 2, title: "Algo" }] };

  it("trie par échéance (sans date à la fin) et ajoute les notes", async () => {
    mockApi({
      "GET /courses": cours,
      "GET /courses/1/assignments": { assignments: [{ id: 10, dueDate: null }, { id: 11, dueDate: 200, submissions: [{ moodleUserId: 7, state: "SUBMITTED" }] }] },
      "GET /courses/2/assignments": { assignments: [{ id: 12, dueDate: 100 }] },
      "GET /submissions": { grades: [{ assignmentId: 11, moodleUserId: 7, grade: 15, state: "GRADED" }] },
    });
    const devoirs = await getAllAssignments({ moodleUserId: 7 });
    expect(devoirs.map((d) => d.id)).toEqual([12, 11, 10]);
    expect(devoirs[1].submission).toMatchObject({ grade: 15, state: "GRADED" });
    expect(groupAssignmentsByCourse(devoirs).map((g) => g.course.title)).toEqual(["Algo", "Réseaux"]);
  });

  it("un cours en erreur ne cache pas les autres", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    mockApi({
      "GET /courses": cours,
      "GET /courses/1/assignments": status(500),
      "GET /courses/2/assignments": { assignments: [{ id: 12 }] },
      "GET /submissions": { grades: [] },
    });
    expect((await getAllAssignments()).map((d) => d.id)).toEqual([12]);
  });

  it("l'enseignant voit les remises des étudiants, pas la sienne", async () => {
    mockApi({
      "GET /courses": { courses: [{ id: 1, title: "Réseaux" }] },
      "GET /courses/1/assignments": {
        assignments: [{ id: 10, dueDate: HIER, submissions: [
          { moodleUserId: 7, state: "SUBMITTED" },
          { moodleUserId: 8, state: "GRADED", grade: 12 },
          { moodleUserId: 1, state: "SUBMITTED" },
        ] }],
      },
      "GET /courses/1/participants": { participants: [
        { moodleUserId: 1, fullname: "Prof", rolesJson: '["editingteacher"]' },
        { moodleUserId: 7, fullname: "A", rolesJson: '["student"]' },
        { moodleUserId: 8, fullname: "B", rolesJson: '["student"]' },
        { moodleUserId: 9, fullname: "C", rolesJson: '["student"]' },
      ] },
    });
    const [devoir] = await getTeacherAssignments({ moodleUserId: 1 });
    expect(devoir).toMatchObject({
      submittedCount: 2, gradedCount: 1, pendingGradeCount: 1, totalCount: 3, isTermine: false,
    });
  });
});

describe("Envoi et notation", () => {
  it("la remise enregistre d'abord le brouillon, puis verrouille", async () => {
    const requetes = mockApi({
      "PUT /assignments/5/draft": { message: "Draft saved locally." },
      "POST /assignments/5/submit": { message: "Assignment locked and submitted locally." },
    });
    const fichier = new File(["x"], "rapport.pdf");
    const res = await submitAssignmentComplete(5, { text: "Ma réponse", files: [fichier] });
    expect(requetes.map((r) => r.cle)).toEqual(["PUT /assignments/5/draft", "POST /assignments/5/submit"]);
    expect(requetes[0].body.get("text")).toBe("Ma réponse");
    expect(requetes[0].body.get("files").name).toBe("rapport.pdf");
    expect(res.message).toMatch(/remis avec succès/);
  });

  it("ne verrouille pas si le brouillon est refusé", async () => {
    const requetes = mockApi({ "PUT /assignments/5/draft": status(400, { error: "Trop de fichiers." }) });
    await expect(submitAssignmentComplete(5, { text: "x" })).rejects.toThrow("Trop de fichiers.");
    await expect(saveStudentDraft(5, { text: "x" })).rejects.toMatchObject({ status: 400 });
    expect(requetes.some((r) => r.cle.startsWith("POST"))).toBe(false);
  });

  it("envoie la note, et montre l'erreur de barème du backend", async () => {
    const requetes = mockApi({ "PUT /submissions/3/grade": { message: "Note enregistrée localement." } });
    expect((await gradeSubmission(3, { grade: 15 })).message).toMatch(/synchronisée avec Moodle/);
    expect(requetes[0].body).toEqual({ grade: 15, feedback: "" });
    mockApi({ "PUT /submissions/3/grade": status(400, { errors: ["La note doit être entre 0 et 20."] }) });
    await expect(gradeSubmission(3, { grade: 99 })).rejects.toThrow("La note doit être entre 0 et 20.");
  });
});

import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Toaster } from "sonner";
import CourseDetail from "@/pages/app/courses/CourseDetail";
import { completionMode, computeProgress, completionsFromSections } from "@/utils/progress";
import { mockApi, status } from "../helpers/api";
import { renderAvecSession } from "../helpers/render";

const etudiant = { user: { id: 1, name: "Amina", role: "STUDENT", moodleUserId: 7 }, isOnline: true };

const module = (id, name, completion) => ({
  id, name, modType: "url", sortOrder: id, visible: true, completion,
  fileResources: [], folderResources: [], assignments: [],
  externalUrls: [{ id: id * 10, name, externalUrl: "https://exemple.org" }],
});

const sections = (modules) => ({
  sections: [{ id: 1, name: "Chapitre 1", sectionIndex: 1, visible: true, modules }],
});

const routes = (modules, extra = {}) => ({
  "GET /courses/1": { course: { id: 1, title: "Analyse numérique" } },
  "GET /courses/1/sections": sections(modules),
  "GET /notes": { notes: [] },
  "GET /files/local": { files: [] },
  ...extra,
});

const ouvrir = (session = etudiant) =>
  renderAvecSession(<><CourseDetail cours={{ id: 1, title: "Analyse numérique" }} /><Toaster /></>, session);

describe("Calcul de la progression", () => {
  it("ne compte que les activités suivies quand Moodle suit le cours", () => {
    const map = completionsFromSections([{ items: [
      { moduleId: 1, completion: { tracking: 1, completed: true } },
      { moduleId: 1, completion: { tracking: 1, completed: true } }, // même activité, 2e fichier
      { moduleId: 2, completion: { tracking: 2, completed: false } },
      { moduleId: 3, completion: null },
    ] }]);
    expect(computeProgress(map)).toMatchObject({ total: 2, done: 1, percent: 50, tracked: true });
    expect(completionMode(map.get(3), true)).toBeNull();
    expect(completionMode(map.get(3), false)).toBe("local");
  });
});

describe("Progression dans un cours", () => {
  it("coche une activité manuelle : la barre avance et l'envoi est annoncé", async () => {
    const requetes = mockApi(routes(
      [module(1, "Lire le chapitre", { tracking: 1, completed: false, sync_status: "SYNCED" }),
       module(2, "Quiz", { tracking: 2, completed: true, sync_status: "SYNCED" })],
      { "PUT /completion/modules/1": ({ body }) => ({ completion: { moduleId: 1, tracking: 1, completed: body.completed, pending: true } }) },
    ));
    ouvrir();
    const barre = await screen.findByRole("progressbar", { name: "Progression du cours" });
    expect(barre).toHaveAttribute("aria-valuenow", "50");

    fireEvent.click(screen.getByRole("button", { name: "Marquer comme terminé : Lire le chapitre" }));
    await waitFor(() => expect(barre).toHaveAttribute("aria-valuenow", "100"));
    expect(screen.getByText("Cours terminé")).toBeInTheDocument();
    expect(await screen.findByText(/1 changement sera envoyé/)).toBeInTheDocument();
    expect(requetes.find((r) => r.cle === "PUT /completion/modules/1").body).toEqual({ completed: true });
    // L'activité automatique n'est pas un bouton
    expect(screen.queryByRole("button", { name: /(Terminé|Marquer comme terminé) : Quiz/ })).toBeNull();
    expect(screen.getByTitle(/Validée automatiquement par Moodle/)).toBeInTheDocument();
  });

  it("revient en arrière si l'enregistrement échoue", async () => {
    mockApi(routes(
      [module(1, "Lire le chapitre", { tracking: 1, completed: false, sync_status: "SYNCED" })],
      { "PUT /completion/modules/1": status(500, { error: "panne" }) },
    ));
    ouvrir();
    const bouton = await screen.findByRole("button", { name: "Marquer comme terminé : Lire le chapitre" });
    fireEvent.click(bouton);
    expect(await screen.findByText(/La progression n'a pas pu être enregistrée|panne/)).toBeInTheDocument();
    await waitFor(() => expect(bouton).toHaveAttribute("aria-pressed", "false"));
  });

  it("cours sans suivi Moodle : cases sur l'ordinateur ; rien pour l'enseignant", async () => {
    mockApi(routes([module(1, "Lien utile", null), module(2, "Autre lien", null)]));
    const { unmount } = ouvrir();
    expect(await screen.findByText(/vos cases restent sur cet ordinateur/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Marquer comme terminé : Lien utile" })).toBeInTheDocument();
    unmount();

    ouvrir({ ...etudiant, user: { ...etudiant.user, role: "TEACHER" } });
    await screen.findAllByText("Lien utile");
    expect(screen.queryByRole("progressbar", { name: "Progression du cours" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Marquer comme terminé/ })).toBeNull();
  });
});

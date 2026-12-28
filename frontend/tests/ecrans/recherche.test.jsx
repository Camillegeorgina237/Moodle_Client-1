import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Navbar } from "@/components/content/Navbar";
import { highlightParts, scoreText, splitTerms } from "@/utils/search";
import { ThemeProvider } from "@/context/ThemeContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { mockApi } from "../helpers/api";
import { renderAvecSession } from "../helpers/render";

const etudiante = { id: 1, name: "Amina Tchoua", role: "STUDENT", moodleUserId: 7 };
const cours = { id: 1, title: "Analyse numérique", shortName: "AN3", categoryName: "Génie informatique" };
const api = {
  "GET /courses": { courses: [cours, { id: 2, title: "Réseaux", shortName: "RX" }] },
  "GET /courses/1/assignments": { assignments: [{ id: 11, courseId: 1, name: "TP 1 : méthode de Newton", dueDate: 1798675200 }] },
  "GET /courses/2/assignments": { assignments: [] },
  "GET /files": { files: [{ id: 5, filename: "Cours_equations.pdf", fileSize: 204800, isDownloaded: true }] },
  "GET /notes": { notes: [{ id: 3, moduleId: 103, moduleName: "Cours 2 : intégrales", courseTitle: "Analyse numérique", content: "Revoir la méthode de Simpson" }] },
  "GET /submissions": { submissions: [] },
  "GET /sync/logs": { logs: [] },
};

const ouvrir = () => renderAvecSession(<ThemeProvider><LanguageProvider><Navbar /></LanguageProvider></ThemeProvider>, { user: etudiante, logout: () => {} }, { route: "/app" });

describe("Recherche : texte", () => {
  it("ignore accents et majuscules, tous les mots doivent apparaître", () => {
    expect(scoreText("TP 1 : Méthode de Newton", splitTerms("METHODE newton"))).toBeGreaterThan(0);
    expect(scoreText("TP 1 : Méthode de Newton", splitTerms("newton lagrange"))).toBe(0);
  });

  it("préfère le début du titre", () => {
    const t = splitTerms("res");
    expect(scoreText("Réseaux", t)).toBeGreaterThan(scoreText("Progrès", t));
  });

  it("surligne en gardant les accents d'origine", () => {
    const parts = highlightParts("Équations", splitTerms("equa"));
    expect(parts).toEqual([{ text: "Équa", match: true }, { text: "tions", match: false }]);
  });
});

describe("Recherche globale (Ctrl+K)", () => {
  it("s'ouvre au clavier et propose les pages", async () => {
    const user = userEvent.setup();
    mockApi(api);
    ouvrir();
    await user.keyboard("{Control>}k{/Control}");
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("combobox")).toHaveFocus();
    expect(dialog.getByRole("option", { name: /Tableau de bord/ })).toBeInTheDocument();
  });

  it("trouve un cours sans accent et l'ouvre avec Entrée", async () => {
    const user = userEvent.setup();
    mockApi(api);
    ouvrir();
    await user.click(screen.getAllByRole("button", { name: "Rechercher" })[0]);
    const dialog = within(await screen.findByRole("dialog"));
    await user.type(dialog.getByRole("combobox"), "analyse numerique");
    expect(await dialog.findByRole("option", { name: /^Analyse numérique/ })).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Enter}");
    expect(screen.getByTestId("adresse")).toHaveTextContent("/app/course/1");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("cherche dans les devoirs et les fichiers", async () => {
    const user = userEvent.setup();
    mockApi(api);
    ouvrir();
    await user.keyboard("{Control>}k{/Control}");
    const dialog = within(await screen.findByRole("dialog"));
    await user.type(dialog.getByRole("combobox"), "newton");
    await user.click(await dialog.findByRole("option", { name: /méthode de Newton/ }));
    expect(screen.getByTestId("adresse")).toHaveTextContent("/app/assignment/11");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await user.keyboard("{Control>}k{/Control}");
    const d2 = within(await screen.findByRole("dialog"));
    await user.type(d2.getByRole("combobox"), "equations");
    expect(await d2.findByRole("option", { name: /Cours_equations\.pdf/ })).toBeInTheDocument();
  });

  it("retrouve une note personnelle par son texte", async () => {
    const user = userEvent.setup();
    mockApi(api);
    ouvrir();
    await user.keyboard("{Control>}k{/Control}");
    const dialog = within(await screen.findByRole("dialog"));
    await user.type(dialog.getByRole("combobox"), "simpson");
    await user.click(await dialog.findByRole("option", { name: /Cours 2 : intégrales/ }));
    expect(screen.getByTestId("adresse")).toHaveTextContent("/app/notes");
  });

  it("dit clairement quand rien ne correspond", async () => {
    const user = userEvent.setup();
    mockApi(api);
    ouvrir();
    await user.keyboard("{Control>}k{/Control}");
    const dialog = within(await screen.findByRole("dialog"));
    await user.type(dialog.getByRole("combobox"), "zzz");
    expect(await dialog.findByText("Aucun résultat pour « zzz »")).toBeInTheDocument();
  });
});

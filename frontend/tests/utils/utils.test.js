import { describe, expect, it, vi } from "vitest";
import {
  filterStudentParticipants,
  filterStudentSubmissions,
  isTeacherParticipant,
} from "@/utils/assignmentParticipants.utils";
import { formatFileSize, getFileExtension, isDownloadableFile } from "@/utils/file.utils";
import { getStoredLang, resolveActiveLang, resolveSystemLang, storeLang } from "@/utils/i18n.utils";
import { applyThemeToDOM, getStoredTheme, storeTheme } from "@/utils/theme.utils";

describe("Participants d'un cours", () => {
  const prof = { moodleUserId: 1, fullname: "Prof", rolesJson: '[{"shortname":"editingteacher"}]' };
  const eleve = { moodleUserId: 2, fullname: "Élève", rolesJson: '["student"]' };
  const moi = { moodleUserId: 3, fullname: "Moi", rolesJson: null };

  it("reconnaît un enseignant, même si les rôles sont absents ou illisibles", () => {
    expect(isTeacherParticipant(prof)).toBe(true);
    expect(isTeacherParticipant(eleve)).toBe(false);
    expect(isTeacherParticipant({ rolesJson: "{cassé" })).toBe(false);
  });

  it("ne garde que les étudiants, sans l'utilisateur connecté", () => {
    expect(filterStudentParticipants([prof, eleve, moi], { moodleUserId: 3 })).toEqual([eleve]);
    const copies = [{ moodleUserId: 1 }, { moodleUserId: 2 }, { moodleUserId: 3 }];
    expect(filterStudentSubmissions(copies, [prof, eleve, moi], { moodleUserId: 3 })).toEqual([{ moodleUserId: 2 }]);
  });
});

describe("Fichiers", () => {
  it("affiche une taille lisible", () => {
    expect(formatFileSize(0)).toBe("0 B");
    expect(formatFileSize(1536)).toBe("1.5 KB");
    expect(formatFileSize(5 * 1024 * 1024)).toBe("5 MB");
  });

  it("reconnaît les extensions sans tenir compte des majuscules", () => {
    expect(getFileExtension("Cours.Final.PDF")).toBe("pdf");
    expect(isDownloadableFile("Cours.PDF")).toBe(true);
    expect(isDownloadableFile("virus.exe")).toBe(false);
    expect(isDownloadableFile("")).toBe(false);
  });
});

describe("Langue", () => {
  it("choisit la langue du navigateur, sinon l'anglais", () => {
    expect(resolveSystemLang("fr-CM")).toBe("fr");
    expect(resolveSystemLang("de-DE")).toBeNull();
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["de-DE", "fr-FR"]);
    expect(resolveActiveLang("system")).toBe("fr");
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["de-DE"]);
    expect(resolveActiveLang("system")).toBe("en");
  });

  it("mémorise le choix et ignore une valeur invalide", () => {
    storeLang("fr");
    expect(getStoredLang()).toBe("fr");
    localStorage.setItem("app_language", "xx");
    expect(getStoredLang()).toBe("system");
  });
});

describe("Thème", () => {
  it("applique le thème sombre puis clair sur la page", () => {
    applyThemeToDOM("dark");
    expect(document.documentElement).toHaveClass("dark");
    applyThemeToDOM("light");
    expect(document.documentElement).not.toHaveClass("dark");
  });

  it("mémorise le choix et revient au thème système si la valeur est invalide", () => {
    storeTheme("dark");
    expect(getStoredTheme()).toBe("dark");
    localStorage.setItem("app_theme", "rose");
    expect(getStoredTheme()).toBe("system");
  });
});

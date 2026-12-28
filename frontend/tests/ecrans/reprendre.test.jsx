import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route, Routes } from "react-router-dom";
import Reader from "@/pages/app/Reader";
import ResumeStrip from "@/components/reader/ResumeStrip";
import { fileKind, readingLabel, readingPercent, resumePoint } from "@/utils/reading";
import { mockApi } from "../helpers/api";
import { renderAvecSession } from "../helpers/render";

// pdf.js simulé : un document de 5 pages, sans dessin réel
vi.mock("pdfjs-dist", () => {
  const page = {
    getViewport: ({ scale }) => ({ width: 600 * scale, height: 800 * scale }),
    render: () => ({ promise: Promise.resolve(), cancel: () => {} }),
  };
  return {
    GlobalWorkerOptions: { workerSrc: "worker.js" },
    getDocument: () => ({ promise: Promise.resolve({ numPages: 5, getPage: async () => page }), destroy: () => {} }),
  };
});

const session = { user: { id: 1, name: "Amina", role: "STUDENT" }, isOnline: true };

const lecture = (extra) => ({
  reading: {
    fileId: 9, filename: "Cours.pdf", mimeType: "application/pdf", fileSize: 1000, downloaded: true,
    courseId: 1, courseTitle: "Analyse numérique", position: 3, total: 5, lastOpenedAt: "2026-12-28T10:00:00Z",
    ...extra,
  },
});

const ouvrirLecteur = () =>
  renderAvecSession(
    <Routes><Route path="/app/read/:fileId" element={<Reader />} /></Routes>,
    session,
    { route: "/app/read/9" },
  );

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:fichier");
  URL.revokeObjectURL = vi.fn();
  Element.prototype.scrollTo = vi.fn();
});
afterEach(() => vi.restoreAllMocks());

describe("Point de reprise", () => {
  it("reconnaît PDF et vidéos, et ne reprend ni au tout début ni à la fin d'une vidéo", () => {
    expect(fileKind({ filename: "td.PDF" })).toBe("pdf");
    expect(fileKind({ filename: "x", mimeType: "video/mp4" })).toBe("video");
    expect(fileKind({ filename: "notes.docx" })).toBe("other");
    expect(resumePoint("pdf", 1, 10)).toBeNull();
    expect(resumePoint("pdf", 4, 10)).toBe(4);
    expect(resumePoint("video", 3, 600)).toBeNull();
    expect(resumePoint("video", 595, 600)).toBeNull();
    expect(resumePoint("video", 750, 2700)).toBe(750);
    expect(readingLabel("pdf", 12, 40)).toBe("Page 12 / 40");
    expect(readingLabel("video", 750, 2700)).toBe("12:30 / 45:00");
    expect(readingPercent(12, 40)).toBe(30);
  });
});

describe("Lecteur intégré", () => {
  it("rouvre un PDF à la dernière page lue et l'enregistre en partant", async () => {
    const requetes = mockApi({
      "GET /reading/files/9": lecture(),
      "GET /files/9/serve": { ok: true },
      "PUT /reading/files/9": ({ body }) => ({ reading: body }),
    });
    const { unmount } = ouvrirLecteur();

    expect(await screen.findByText("Reprise à la page 3")).toBeInTheDocument();
    expect(await screen.findByText("/ 5")).toBeInTheDocument();
    expect(screen.getByLabelText("Aller à la page")).toHaveValue("3");

    unmount(); // quitter la page enregistre la dernière position
    await waitFor(() => {
      const put = requetes.find((r) => r.cle === "PUT /reading/files/9");
      expect(put?.body).toEqual({ position: 3, total: 5 });
    });
  });

  it("reprend une vidéo à la bonne seconde, avec « Revenir au début »", async () => {
    mockApi({
      "GET /reading/files/9": lecture({ filename: "Cours.mp4", mimeType: "video/mp4", position: 750, total: 2700 }),
      "GET /files/9/serve": { ok: true },
      "PUT /reading/files/9": ({ body }) => ({ reading: body }),
    });
    ouvrirLecteur();

    const video = await screen.findByTestId("video-reader");
    Object.defineProperty(video, "duration", { value: 2700, configurable: true });
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(750);
    expect(screen.getByText("Reprise à 12:30")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Revenir au début" }));
    expect(video.currentTime).toBe(0);
    expect(screen.queryByText("Reprise à 12:30")).not.toBeInTheDocument();
  });

  it("propose de télécharger un fichier pas encore sur l'ordinateur", async () => {
    let telecharge = false;
    const requetes = mockApi({
      "GET /reading/files/9": () => lecture({ downloaded: telecharge, position: null, total: null }),
      "POST /files/9/download": () => { telecharge = true; return { file: { id: 9 } }; },
      "GET /files/9/serve": { ok: true },
    });
    ouvrirLecteur();

    fireEvent.click(await screen.findByRole("button", { name: "Télécharger pour lire" }));
    expect(await screen.findByText("/ 5")).toBeInTheDocument();
    expect(requetes.map((r) => r.cle)).toContain("POST /files/9/download");
  });
});

describe("Reprendre sur le tableau de bord", () => {
  it("liste les derniers fichiers, les rouvre et permet d'en retirer", async () => {
    const requetes = mockApi({
      "GET /reading/recent": {
        recent: [
          lecture({ fileId: 9, filename: "Cours.pdf", position: 12, total: 40 }).reading,
          lecture({ fileId: 4, filename: "TD.docx", mimeType: null, position: null, total: null }).reading,
        ],
      },
      "DELETE /reading/files/4": { __status: 204 },
    });
    renderAvecSession(<ResumeStrip />, session);

    expect(await screen.findByText("Page 12 / 40")).toBeInTheDocument();
    expect(screen.getByText("Ouvert le 28 déc.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Retirer TD.docx de « Reprendre »" }));
    expect(screen.queryByText("TD.docx")).not.toBeInTheDocument();
    await waitFor(() => expect(requetes.map((r) => r.cle)).toContain("DELETE /reading/files/4"));

    await act(async () => fireEvent.click(screen.getByText("Cours.pdf")));
    expect(screen.getByTestId("adresse")).toHaveTextContent("/app/read/9");
  });

  it("ne s'affiche pas quand rien n'a été ouvert", async () => {
    const requetes = mockApi({ "GET /reading/recent": { recent: [] } });
    renderAvecSession(<ResumeStrip />, session);
    await waitFor(() => expect(requetes).toHaveLength(1));
    expect(screen.queryByText("Reprendre")).not.toBeInTheDocument();
  });
});

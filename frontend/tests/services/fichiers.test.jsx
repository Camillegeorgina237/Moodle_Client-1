import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DocumentSplitViewer } from "@/pages/app/evaluations/components/DocumentSplitViewer";
import { serveFile } from "@/services/files.service";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Type du blob que serveFile() donne au navigateur pour un fichier reçu avec ce type */
const typeOuvert = async (type) => {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, blob: async () => new Blob(["contenu"], { type }) })));
  expect(await serveFile(1)).toBe("blob:test");
  return window.URL.createObjectURL.mock.lastCall[0].type;
};

describe("Ouverture d'un fichier", () => {
  const original = window.URL.createObjectURL;
  beforeEach(() => { window.URL.createObjectURL = vi.fn(() => "blob:test"); }); // absent de jsdom
  afterEach(() => { window.URL.createObjectURL = original; });

  it.each(["text/html", "application/xhtml+xml", "image/svg+xml", "text/xml", "text/xsl"])(
    "%s : téléchargé, jamais ouvert comme une page de l'application",
    async (type) => expect(await typeOuvert(type)).toBe("application/octet-stream"),
  );

  it.each(["application/pdf", "image/png", "video/mp4", DOCX])(
    "%s : garde son type",
    async (type) => expect(await typeOuvert(type)).toBe(type),
  );
});

describe("Aperçu d'un fichier rendu", () => {
  const apercu = (filename, mimeType) =>
    render(<DocumentSplitViewer preview={{ url: "blob:test", filename, mimeType }} onClose={() => {}} />);

  it("propose le téléchargement d'un SVG au lieu d'une image cassée", () => {
    apercu("schema.svg", "image/svg+xml");
    expect(screen.getByRole("button", { name: "Télécharger / ouvrir le fichier" })).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "schema.svg" })).not.toBeInTheDocument();
  });

  it("affiche toujours une photo", () => {
    apercu("photo.png", "image/png");
    expect(screen.getByRole("img", { name: "photo.png" })).toHaveAttribute("src", "blob:test");
  });
});

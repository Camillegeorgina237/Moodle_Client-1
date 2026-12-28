import { describe, expect, it, vi } from "vitest";
import { isHttpUrl, openExternalLink } from "@/utils/links";

const DANGEREUX = ["javascript:alert(1)", " JaVaScRiPt:alert(1)", "java\tscript:alert(1)", "data:text/html,<script>alert(1)</script>", "exemple.com", "", null];

describe("Liens externes", () => {
  it.each(DANGEREUX)("n'ouvre pas %j", (url) => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    expect(openExternalLink(url)).toBe(false);
    expect(open).not.toHaveBeenCalled();
    expect(isHttpUrl(url)).toBe(false);
  });

  it("ouvre un lien web dans un onglet qui n'a pas accès à l'application", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    expect(openExternalLink("https://exemple.com/page")).toBe(true);
    expect(open).toHaveBeenCalledWith("https://exemple.com/page", "_blank", expect.stringContaining("noopener"));
  });
});

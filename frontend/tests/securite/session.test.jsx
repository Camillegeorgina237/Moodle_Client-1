import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import apiClient from "@/client/apiClient";
import { useAuth } from "@/context/AuthContext";
import { serveFile } from "@/services/files.service";
import { mockApi, status } from "../helpers/api";
import { renderApp } from "../helpers/render";

const TOKEN = "token-secret";

function Boutons() {
  const { user, logout } = useAuth();
  return <button onClick={logout}>{user ? `Quitter ${user.name}` : "Personne"}</button>;
}

const ouvrirSession = async (routes = {}) => {
  localStorage.setItem("access_token", TOKEN);
  const requetes = mockApi({
    "GET /auth/me": { user: { name: "Awa", role: "TEACHER" } },
    "GET /auth/profiles": { profiles: [] },
    "GET /auth/moodle-status": { reachable: true },
    "POST /auth/logout": status(204),
    ...routes,
  });
  renderApp(<Boutons />);
  return { requetes, bouton: await screen.findByText("Quitter Awa") };
};

describe("Session et données gardées dans le navigateur", () => {
  it("la déconnexion efface le token, le profil et le rôle", async () => {
    const { bouton } = await ouvrirSession();
    expect(localStorage.getItem("user_role")).toBe("teacher");
    await userEvent.click(bouton);
    await screen.findByText("Personne");
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/token-secret|Awa|teacher/i);
  });

  it("la déconnexion ferme aussi la session côté backend", async () => {
    const { requetes, bouton } = await ouvrirSession();
    await userEvent.click(bouton);
    await screen.findByText("Personne");
    const requete = await waitFor(() => {
      const trouvee = requetes.find((r) => r.cle === "POST /auth/logout");
      expect(trouvee).toBeDefined();
      return trouvee;
    });
    // Envoyée avec le token, même s'il est effacé juste après
    expect(new Headers(requete.headers).get("Authorization")).toBe(`Bearer ${TOKEN}`);
  });

  it("la déconnexion marche même si le backend ne répond pas", async () => {
    const { bouton } = await ouvrirSession({ "POST /auth/logout": () => { throw new TypeError("Failed to fetch"); } });
    await userEvent.click(bouton);
    await screen.findByText("Personne");
    expect(localStorage.getItem("access_token")).toBeNull();
  });

  it("le token voyage dans l'en-tête, jamais dans l'adresse", async () => {
    localStorage.setItem("access_token", TOKEN);
    const requetes = mockApi({ "GET /courses": { courses: [] }, "GET /files/7/serve": {} });
    vi.stubGlobal("URL", class extends URL { static createObjectURL() { return "blob:test"; } });
    await apiClient.get("/courses");
    await serveFile(7);
    expect(requetes).toHaveLength(2);
    for (const { url, headers } of requetes) {
      expect(url.href).not.toContain(TOKEN);
      expect(new Headers(headers).get("Authorization")).toBe(`Bearer ${TOKEN}`);
    }
  });
});

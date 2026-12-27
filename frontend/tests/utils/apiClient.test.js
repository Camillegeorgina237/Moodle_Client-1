import { describe, expect, it, vi } from "vitest";
import apiClient from "@/client/apiClient";
import { getToken, setToken } from "@/utils/api.utils";
import { mockApi, status } from "../helpers/api";

describe("apiClient", () => {
  it("envoie le token, sauf pour les routes publiques", async () => {
    setToken("jeton");
    const requetes = mockApi({ "GET /courses": {}, "GET /auth/profiles": {} });
    await apiClient.get("/courses");
    await apiClient.get("/auth/profiles", { withAuth: false });
    expect(requetes[0].headers.Authorization).toBe("Bearer jeton");
    expect(requetes[1].headers).not.toHaveProperty("Authorization");
  });

  it("ajoute les paramètres utiles et ignore ceux qui sont vides", async () => {
    const requetes = mockApi({ "GET /sync/logs": {} });
    await apiClient.get("/sync/logs", { params: { limit: 10, offset: 0, status: undefined } });
    expect(requetes[0].url.search).toBe("?limit=10&offset=0");
  });

  it("envoie le JSON, et laisse le navigateur gérer les formulaires avec fichiers", async () => {
    const requetes = mockApi({ "POST /x": {} });
    await apiClient.post("/x", { body: { a: 1 } });
    await apiClient.post("/x", { body: new FormData() });
    expect(requetes[0].body).toEqual({ a: 1 });
    expect(requetes[0].headers["Content-Type"]).toBe("application/json");
    expect(requetes[1].headers).not.toHaveProperty("Content-Type");
  });

  it("401 : efface le token et prévient l'application", async () => {
    setToken("jeton");
    const expire = vi.fn();
    window.addEventListener("auth:session-expired", expire, { once: true });
    mockApi({ "GET /courses": status(401) });
    await expect(apiClient.get("/courses")).rejects.toMatchObject({ status: 401 });
    expect(getToken()).toBeNull();
    expect(expire).toHaveBeenCalledOnce();
  });

  it("401 au login : simple mauvais mot de passe, la session n'est pas touchée", async () => {
    setToken("jeton");
    mockApi({ "POST /auth/login": status(401, { error: "Invalid client password" }) });
    await expect(apiClient.post("/auth/login", { withAuth: false })).rejects.toMatchObject({
      status: 401, message: "Invalid client password",
    });
    expect(getToken()).toBe("jeton");
  });

  it("reprend le message d'erreur du backend", async () => {
    mockApi({
      "POST /a": status(403, { error: "Accès refusé" }),
      "POST /b": status(400, { errors: ["nom requis", "date requise"] }),
      "POST /c": status(500),
    });
    await expect(apiClient.post("/a")).rejects.toMatchObject({ message: "Accès refusé" });
    await expect(apiClient.post("/b")).rejects.toMatchObject({ message: "nom requis, date requise" });
    await expect(apiClient.post("/c")).rejects.toMatchObject({ message: "Erreur 500" });
  });

  it("204 renvoie null, et un backend injoignable donne le statut 0", async () => {
    mockApi({ "DELETE /x": status(204) });
    expect(await apiClient.delete("/x")).toBeNull();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(apiClient.get("/x")).rejects.toMatchObject({ isApiError: true, status: 0 });
  });
});

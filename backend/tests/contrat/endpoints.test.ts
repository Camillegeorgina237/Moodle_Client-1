// Vérifie que chaque adresse utilisée par le frontend existe vraiment dans le backend.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { API_PREFIX, listRoutes } from "../../src/routes/index.js";

const fichier = path.resolve(import.meta.dirname, "../../../frontend/src/config/endpoints.js");
const { ENDPOINTS } = (await import(pathToFileURL(fichier).href)) as { ENDPOINTS: Record<string, unknown> };

/** Toutes les adresses de ENDPOINTS ; les fonctions reçoivent 1 comme identifiant */
const adresses = (valeur: unknown, nom: string): [string, string][] => {
  if (typeof valeur === "string") return [[nom, valeur]];
  if (typeof valeur === "function") return [[nom, String(valeur(1, 1))]];
  return Object.entries(valeur as object).flatMap(([cle, v]) => adresses(v, nom ? `${nom}.${cle}` : cle));
};

const routes = [
  `${API_PREFIX}/health`, // déclarée hors de ROUTE_MODULES
  ...listRoutes().map((r) => r.path),
].map((p) => new RegExp(`^${p.replace(/:[^/]+/g, "[^/]+")}$`));

describe("frontend/src/config/endpoints.js correspond aux routes du backend", () => {
  it.each(adresses(ENDPOINTS, ""))("%s → %s", (_nom, adresse) => {
    expect(routes.some((r) => r.test(`${API_PREFIX}${adresse}`))).toBe(true);
  });
});

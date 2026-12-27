// Backend simulé : associe "MÉTHODE /chemin" à une réponse.
import { vi } from "vitest";

const BASE = "http://api.test/api/v1";

/** Réponse avec un code HTTP particulier : status(403, { error: "..." }) */
export const status = (code, body = null) => ({ __status: code, body });

/**
 * mockApi({ "GET /courses": { courses: [] }, "POST /auth/login": status(401) })
 * Une fonction reçoit la requête { url, body, headers }. Une route non prévue répond 404.
 * Renvoie la liste des requêtes reçues, dans l'ordre.
 */
export function mockApi(routes) {
  const requetes = [];
  vi.stubGlobal("fetch", vi.fn(async (adresse, init = {}) => {
    const url = new URL(adresse);
    const cle = `${init.method ?? "GET"} ${url.href.slice(BASE.length).split("?")[0]}`;
    const body = typeof init.body === "string" ? JSON.parse(init.body) : init.body;
    const requete = { cle, url, body, headers: init.headers ?? {} };
    requetes.push(requete);

    let reponse = cle in routes ? routes[cle] : status(404, { error: `Route non simulée : ${cle}` });
    if (typeof reponse === "function") reponse = await reponse(requete);
    const code = reponse?.__status ?? 200;
    const contenu = reponse?.__status ? reponse.body : reponse;
    return new Response(code === 204 ? null : JSON.stringify(contenu), { status: code });
  }));
  return requetes;
}

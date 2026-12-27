import { afterEach, describe, expect, it, vi } from "vitest";

// setup.ts remplace moodleFetch : ici on teste le vrai module, avec un fetch simulé.
const { flattenParams, getMoodleToken, isMoodleTokenError, moodleFetch } =
  await vi.importActual<typeof import("../../src/config/moodleApi.js")>("../../src/config/moodleApi.js");

const stubFetch = (body: unknown, init: ResponseInit = {}) => {
  const mock = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), init));
  vi.stubGlobal("fetch", mock);
  return mock;
};
afterEach(() => vi.unstubAllGlobals());

describe("Appels à Moodle", () => {
  it("met les paramètres au format attendu par Moodle", () => {
    expect(flattenParams({ ids: [5, 12], events: [{ name: "x", repeat: 0 }], options: { a: true }, vide: null, rien: undefined }))
      .toEqual({ "ids[0]": "5", "ids[1]": "12", "events[0][name]": "x", "events[0][repeat]": "0", "options[a]": "true" });
  });

  it("envoie le token dans le corps, jamais dans l'adresse, et lit l'heure du serveur", async () => {
    const mock = stubFetch({ ok: 1 }, { headers: { Date: "Sat, 04 Apr 2026 07:12:56 GMT" } });
    const res = await moodleFetch("ma_fonction", { id: 3 }, "token-secret");
    expect(res).toEqual({ data: { ok: 1 }, servertime: Date.UTC(2026, 3, 4, 7, 12, 56) / 1000 });

    const [url, init] = mock.mock.calls[0]!;
    expect(url).toBe("http://moodle.test/webservice/rest/server.php");
    expect(Object.fromEntries(init.body as URLSearchParams)).toMatchObject({
      wstoken: "token-secret", wsfunction: "ma_fonction", id: "3",
    });
  });

  it("transforme une erreur Moodle renvoyée en HTTP 200 en vraie erreur", async () => {
    stubFetch({ exception: "moodle_exception", errorcode: "invalidtoken", message: "Jeton invalide" });
    const err = await moodleFetch("f", {}, "t").catch((e: unknown) => e);
    expect(err).toMatchObject({ errorcode: "invalidtoken", message: "Jeton invalide" });
    expect(isMoodleTokenError(err)).toBe(true);
  });

  it("signale un serveur injoignable ou en panne", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNREFUSED")));
    await expect(moodleFetch("f", {}, "t")).rejects.toMatchObject({ isNetworkError: true });
    stubFetch({}, { status: 500 });
    await expect(moodleFetch("f", {}, "t")).rejects.toMatchObject({ errorcode: "http_error" });
  });

  it("getMoodleToken renvoie le token, ou l'erreur de Moodle", async () => {
    stubFetch({ token: "abc" });
    expect(await getMoodleToken("u", "p")).toBe("abc");
    stubFetch({ error: "Identifiants invalides", errorcode: "invalidlogin" });
    await expect(getMoodleToken("u", "p")).rejects.toMatchObject({ errorcode: "invalidlogin" });
    stubFetch({});
    await expect(getMoodleToken("u", "p")).rejects.toMatchObject({ errorcode: "no_token" });
  });
});

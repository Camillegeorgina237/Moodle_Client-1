import { beforeEach, describe, expect, it, vi } from "vitest";
import { startSync, subscribeSyncProgress } from "@/services/sync.service";
import { setToken } from "@/utils/api.utils";
import { mockApi, status } from "../helpers/api";

beforeEach(() => {
  setToken("jeton");
  // Ouverte en plus du fetch par sync.service.js, sans être lue
  vi.stubGlobal("EventSource", class { close() {} });
});

/** Simule le flux de progression, découpé en morceaux comme sur le réseau */
const stubFlux = (...morceaux) => {
  const encoder = new TextEncoder();
  const flux = new ReadableStream({
    start(c) {
      for (const m of morceaux) c.enqueue(encoder.encode(m));
      c.close();
    },
  });
  const fetch = vi.fn(async () => new Response(flux));
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

const suivre = () =>
  new Promise((resolve) => {
    const progres = [];
    subscribeSyncProgress("abc", {
      onProgress: (d) => progres.push(d.progress),
      onComplete: (data) => resolve({ progres, data }),
      onError: (erreur) => resolve({ progres, erreur }),
    });
  });

describe("Synchronisation", () => {
  it("lance la synchro et renvoie son identifiant", async () => {
    mockApi({ "POST /sync/start": status(202, { syncId: "abc" }) });
    expect(await startSync()).toMatchObject({ syncId: "abc" });
  });

  it("transmet l'erreur si une synchro tourne déjà", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockApi({ "POST /sync/start": status(409, { error: "déjà en cours", syncId: "abc" }) });
    await expect(startSync()).rejects.toMatchObject({ status: 409, data: { syncId: "abc" } });
  });

  it("suit la progression jusqu'à la fin, même si un message arrive coupé en deux", async () => {
    const fetch = stubFlux(
      'event: progress\ndata: {"progress":20}\n\nevent: prog',
      'ress\ndata: {"progress":95}\n\n',
      'event: complete\ndata: {"pushed":1,"pulled":4}\n\n',
    );
    const { progres, data } = await suivre();
    expect(progres).toEqual([20, 95]);
    expect(data).toMatchObject({ pushed: 1, pulled: 4 });
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe("Bearer jeton");
  });

  it("signale l'échec de la synchro ou du flux", async () => {
    stubFlux('event: error\ndata: {"message":"Moodle injoignable"}\n\n');
    expect((await suivre()).erreur.message).toBe("Moodle injoignable");
    mockApi({ "GET /sync/abc/progress": status(404) });
    expect((await suivre()).erreur.message).toBe("HTTP 404");
  });
});

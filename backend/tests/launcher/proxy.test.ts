import request from "supertest";
import { describe, expect, it } from "vitest";
import app from "../../src/app.js";
import { API_PREFIX } from "../../src/routes/index.js";

/** Essais restants pour cette adresse, d'après l'en-tête RateLimit de la limite par IP */
const remaining = async (forwardedFor: string): Promise<number> => {
  const res = await request(app)
    .post(`${API_PREFIX}/auth/login`)
    .set("X-Forwarded-For", forwardedFor)
    .send({});
  return Number(/;\s*r=(\d+)/.exec(String(res.headers["ratelimit"]))?.[1]);
};

describe("API relayée par le frontend", () => {
  it("compte les essais de connexion par ordinateur du réseau, pas tous ensemble", async () => {
    const first = await remaining("192.168.1.20");
    expect(first).toBeGreaterThan(0);
    expect(await remaining("192.168.1.20")).toBe(first - 1);
    expect(await remaining("192.168.1.21")).toBe(first);
    // une adresse inventée par le navigateur est à gauche : seule la dernière compte
    expect(await remaining("1.2.3.4, 192.168.1.20")).toBe(first - 2);
  });
});

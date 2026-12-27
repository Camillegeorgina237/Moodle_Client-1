// Traduction des erreurs pour l'utilisateur (src/utils/errors.js)
import { describe, expect, it } from "vitest";
import { describeError, errorKind, errorText } from "@/utils/errors";
import fr from "@/i18n/locales/fr.json";

const api = (status, data = null) => ({ isApiError: true, status, data, message: "brut" });

describe("Erreurs de l'API", () => {
  it.each([
    [api(0), "serverDown"],
    [api(408), "timeout"],
    [api(503, { code: "PROFILE_DB_UNAVAILABLE" }), "profileUnavailable"],
    [api(502, { errorcode: "invalidlogin" }), "moodleCredentials"],
    [api(401, { errorcode: "invalidtoken" }), "moodleToken"],
    [api(401), "sessionExpired"],
    [api(403), "forbidden"],
    [api(404), "notFound"],
    [api(409), "conflict"],
    [api(413), "tooLarge"],
    [api(429), "tooManyAttempts"],
    [api(503), "moodleUnreachable"],
    [api(500), "server"],
  ])("%j → %s", (erreur, attendu) => {
    expect(errorKind(erreur)).toBe(attendu);
  });

  it("ne montre jamais le message brut du backend", () => {
    const { reason, hint } = describeError(api(500, { error: "PrismaClientKnownRequestError" }));
    expect(`${reason} ${hint}`).not.toMatch(/Prisma|brut/);
    expect(reason).toBe(fr.errors.server.reason);
  });

  it("le serveur local arrêté n'est pas présenté comme une panne d'internet", () => {
    expect(errorText(api(0))).toContain(fr.errors.serverDown.reason);
  });
});

describe("Erreurs du front", () => {
  it("garde le texte d'une erreur écrite pour l'utilisateur", () => {
    expect(describeError(new Error("Ajoutez au moins un fichier.")).reason).toBe("Ajoutez au moins un fichier");
  });

  it("reste générique pour une erreur de programmation", () => {
    expect(describeError(new TypeError("x is undefined")).kind).toBe("unknown");
  });
});

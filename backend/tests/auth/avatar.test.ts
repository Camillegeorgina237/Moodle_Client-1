import { describe, expect, it } from "vitest";
import { api, apiAs } from "../helpers/api.js";
import { createTestProfile } from "../helpers/db.js";
import { AVATAR_MAX_BYTES } from "../../src/validators/auth.validator.js";

// Plus petit PNG valide (1×1 transparent)
const PNG_1PX =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

describe("Photo de profil : PUT / DELETE /auth/me/avatar", () => {
  it("enregistre la photo, la renvoie dans /auth/me puis la retire", async () => {
    const p = await createTestProfile();
    const put = await apiAs(p, "put", "/auth/me/avatar").send({ image: PNG_1PX });
    expect(put.status).toBe(200);
    expect(put.body.user.avatar).toBe(PNG_1PX);

    expect((await apiAs(p, "get", "/auth/me")).body.user.avatar).toBe(PNG_1PX);

    const del = await apiAs(p, "delete", "/auth/me/avatar");
    expect(del.status).toBe(200);
    expect(del.body.user.avatar).toBeNull();
  });

  it("refuse ce qui n'est pas une image JPEG, PNG ou WebP, ou dont le contenu ment", async () => {
    const p = await createTestProfile();
    const refus = [
      undefined,
      "pas une image",
      "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
      // annoncé PNG, mais contenu texte
      `data:image/png;base64,${Buffer.from("bonjour").toString("base64")}`,
    ];
    for (const image of refus) {
      expect((await apiAs(p, "put", "/auth/me/avatar").send({ image })).status).toBe(400);
    }
  });

  it("refuse une image trop lourde", async () => {
    const p = await createTestProfile();
    const lourd = Buffer.alloc(AVATAR_MAX_BYTES + 10);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(lourd);
    const res = await apiAs(p, "put", "/auth/me/avatar").send({ image: `data:image/png;base64,${lourd.toString("base64")}` });
    expect([400, 413]).toContain(res.status);
  });

  it("401 sans token", async () => {
    expect((await api("put", "/auth/me/avatar").send({ image: PNG_1PX })).status).toBe(401);
  });

  it("la photo d'un profil ne se voit pas depuis un autre", async () => {
    const a = await createTestProfile();
    const b = await createTestProfile();
    await apiAs(a, "put", "/auth/me/avatar").send({ image: PNG_1PX });
    expect((await apiAs(b, "get", "/auth/me")).body.user.avatar).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { getCursor, saveCursor } from "../../src/sync/cursor.js";
import { diagnose } from "../../src/sync/diagnose.js";
import { resolveConflict } from "../../src/sync/resolve.js";
import { createTestProfile, dbOf } from "../helpers/db.js";

describe("Règles de synchronisation", () => {
  it.each([
    // modifié sur Moodle, modifié en local, résultat
    [false, false, "NOTHING"],
    [true, false, "PULL"],
    [false, true, "PUSH"],
    [true, true, "CONFLICT"],
  ])("serveur modifié=%s, local modifié=%s → %s", (serveur, local, attendu) => {
    const entite = { sync_status: local ? "PENDING_PUSH" : "SYNCED" };
    expect(diagnose(entite, serveur ? 200 : 50, 100)).toBe(attendu);
  });

  it("en cas de conflit, l'étudiant garde sa copie et Moodle garde les cours et les notes", () => {
    expect(resolveConflict("assignment_submission")).toBe("PUSH");
    expect(resolveConflict("profile")).toBe("PUSH");
    expect(resolveConflict("course")).toBe("PULL");
    expect(resolveConflict("grade")).toBe("PULL");
  });

  it("le curseur recule de 60 s pour ne rien manquer", async () => {
    const p = await createTestProfile();
    expect(await getCursor(dbOf(p), p.id)).toBe(0);
    await saveCursor(dbOf(p), p.id, 1000);
    expect(await getCursor(dbOf(p), p.id)).toBe(940);
    await saveCursor(dbOf(p), p.id, 2000);
    expect(await getCursor(dbOf(p), p.id)).toBe(1940);
  });
});

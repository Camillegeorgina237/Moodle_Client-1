import path from "node:path";
import { describe, expect, it } from "vitest";
import { apiAs } from "../helpers/api.js";
import { createTestProfile, dbOf, type TestProfile } from "../helpers/db.js";
import { getUserMediaDir } from "../../src/utils/storage.js";
import { writeMediaFile } from "../../src/utils/mediaCrypto.js";

const CONTENU = "<script>alert(1)</script>";

let n = 0;
/** Ouvre un fichier déjà téléchargé, enregistré avec ce type */
const ouvrir = async (p: TestProfile, mimeType: string | null) => {
  const localPath = `actif_${++n}`;
  await writeMediaFile(p.email, path.join(getUserMediaDir(p.email), localPath), Buffer.from(CONTENU));
  const file = await dbOf(p).localFile.create({ data: { filename: `fichier${n}`, mimeType, localPath } });
  return apiAs(p, "get", `/files/${file.id}/serve`).buffer(true).parse((res, done) => {
    const parts: Buffer[] = [];
    res.on("data", (part: Buffer) => parts.push(part));
    res.on("end", () => done(null, Buffer.concat(parts)));
  });
};

describe("Ouverture d'un fichier : HTML et SVG ne s'exécutent pas", () => {
  it.each([
    "text/html", "TEXT/HTML; charset=utf-8", "application/xhtml+xml", "image/svg+xml",
    "text/xml", "application/xml", "text/xsl", "application/rss+xml",
  ])("%s : envoyé en téléchargement, contenu intact", async (mimeType) => {
    const res = await ouvrir(await createTestProfile(), mimeType);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("application/octet-stream");
    expect(res.headers["content-disposition"]).toMatch(/^attachment;/);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.body.toString()).toBe(CONTENU);
  });

  it.each([
    "application/pdf", "image/png", "video/mp4",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ])("%s : garde son type et s'ouvre comme avant", async (mimeType) => {
    const res = await ouvrir(await createTestProfile(), mimeType);
    expect(res.headers["content-type"]).toBe(mimeType);
    expect(res.headers["content-disposition"]).toMatch(/^inline;/);
  });

  it("type inconnu : téléchargement sans type deviné", async () => {
    const res = await ouvrir(await createTestProfile(), null);
    expect(res.headers["content-type"]).toBe("application/octet-stream");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });
});

import { describe, expect, it } from "vitest";
import { rebaseMoodleFileUrl, rebaseStoredFileUrls } from "../../src/utils/moodleUrl.js";
import { createTestProfile, dbOf } from "../helpers/db.js";

const OLD = "http://localhost/moodle";
const NEW = "http://192.168.1.10";
const file = "/webservice/pluginfile.php/42/mod_resource/content/1/cours.pdf?forcedownload=1";

describe("changement d'adresse de Moodle", () => {
  it("remplace l'adresse et garde le chemin du fichier", () => {
    expect(rebaseMoodleFileUrl(OLD + file, `${NEW}/`)).toBe(NEW + file);
    expect(rebaseMoodleFileUrl(NEW + file, OLD)).toBe(OLD + file);
    expect(rebaseMoodleFileUrl("https://example.com/a.pdf", NEW)).toBe("https://example.com/a.pdf");
  });

  it("met à jour les fichiers enregistrés sans créer de doublon", async () => {
    const db = dbOf(await createTestProfile());
    await db.localFile.create({ data: { filename: "cours.pdf", moodleUrl: OLD + file, localPath: "file_1.pdf" } });
    await db.localFile.create({ data: { filename: "a.pdf", moodleUrl: OLD + "/webservice/pluginfile.php/1/a.pdf" } });
    await db.localFile.create({ data: { filename: "a.pdf", moodleUrl: NEW + "/webservice/pluginfile.php/1/a.pdf" } });
    await db.localFile.create({ data: { filename: "local.pdf" } });

    expect(await rebaseStoredFileUrls(db, NEW)).toBe(1);
    expect(await rebaseStoredFileUrls(db, NEW)).toBe(0);
    const moved = await db.localFile.findUnique({ where: { moodleUrl: NEW + file } });
    expect(moved?.localPath).toBe("file_1.pdf");
    expect(await db.localFile.count()).toBe(4);
  });
});

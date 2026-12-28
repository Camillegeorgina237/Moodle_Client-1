import request from "supertest";
import { describe, expect, it } from "vitest";
import app from "../../src/app.js";
import { API_PREFIX } from "../../src/routes/index.js";
import { acceptedMimeType, MAX_COURSE_IMAGE_BYTES } from "../../src/middlewares/upload.js";
import { apiAs, createAssignment, createCourse } from "../helpers/api.js";
import { authHeader, createTestProfile, dbOf } from "../helpers/db.js";

describe("uploads : limites et types de fichiers", () => {
  it("refuse un type actif comme SVG pour l'image de couverture", async () => {
    const teacher = await createTestProfile({ role: "TEACHER" });
    const response = await request(app)
      .post(`${API_PREFIX}/courses`)
      .set(authHeader(teacher))
      .field("title", "Cours")
      .attach("image", Buffer.from("<svg></svg>"), {
        filename: "cover.svg",
        contentType: "image/svg+xml",
      });

    expect(response.status).toBe(415);
    expect(response.body.error).toMatch(/Type de fichier non autorisé/);
  });

  it("limite les images de couverture à 5 Mo", async () => {
    const teacher = await createTestProfile({ role: "TEACHER" });
    const response = await request(app)
      .post(`${API_PREFIX}/courses`)
      .set(authHeader(teacher))
      .field("title", "Cours")
      .attach("image", Buffer.alloc(MAX_COURSE_IMAGE_BYTES + 1), {
        filename: "cover.png",
        contentType: "image/png",
      });

    expect(response.status).toBe(413);
    expect(response.body.code).toBe("LIMIT_FILE_SIZE");
  });

  it("limite à 10 le nombre de fichiers d'un brouillon", async () => {
    const student = await createTestProfile();
    let upload = request(app)
      .put(`${API_PREFIX}/assignments/1/draft`)
      .set(authHeader(student))
      .field("text", "réponse");

    for (let index = 0; index < 11; index++) {
      upload = upload.attach("files", Buffer.from("pdf"), {
        filename: `document-${index}.pdf`,
        contentType: "application/pdf",
      });
    }

    const response = await upload;
    expect(response.status).toBe(413);
    expect(response.body.code).toBe("LIMIT_FILE_COUNT");
  });

  it("refuse un MIME exécutable sur les fichiers d'activité", async () => {
    const teacher = await createTestProfile({ role: "TEACHER" });
    const response = await request(app)
      .post(`${API_PREFIX}/modules/courses/1/sections/1`)
      .set(authHeader(teacher))
      .field("modType", "resource")
      .field("name", "Ressource")
      .attach("files", Buffer.from("executable"), {
        filename: "program.exe",
        contentType: "application/x-msdownload",
      });

    expect(response.status).toBe(415);
    expect(response.body.error).toMatch(/Type de fichier non autorisé/);
  });

  it("accepte les vidéos d'un devoir : MP4, MOV de téléphone, MKV sans type connu", async () => {
    const p = await createTestProfile();
    const course = await createCourse(p);
    const devoir = await createAssignment(p, course.id);
    const res = await apiAs(p, "put", `/assignments/${devoir.id}/draft`)
      .field("text", "")
      .attach("files", Buffer.from("mp4"), { filename: "expose.mp4", contentType: "video/mp4" })
      .attach("files", Buffer.from("mov"), { filename: "IMG_0042.MOV", contentType: "video/quicktime" })
      .attach("files", Buffer.from("mkv"), { filename: "demo.mkv", contentType: "application/octet-stream" });
    expect(res.status).toBe(200);

    const fichiers = await dbOf(p).localFile.findMany({ orderBy: { filename: "asc" } });
    // Le MKV reçoit son vrai type : le lecteur vidéo le reconnaît
    expect(fichiers.map((f) => [f.filename, f.mimeType])).toEqual([
      ["IMG_0042.MOV", "video/quicktime"],
      ["demo.mkv", "video/x-matroska"],
      ["expose.mp4", "video/mp4"],
    ]);
  });

  it("accepte une vidéo dans une ressource de cours", async () => {
    const teacher = await createTestProfile({ role: "TEACHER" });
    const response = await request(app)
      .post(`${API_PREFIX}/modules/courses/1/sections/1`)
      .set(authHeader(teacher))
      .field("modType", "resource")
      .field("name", "Vidéo du cours")
      .attach("files", Buffer.from("video"), { filename: "cours-1.mov", contentType: "video/quicktime" });
    expect(response.status).not.toBe(415);
  });

  it("ne devine le type par l'extension que pour les vidéos", () => {
    const documents = new Set(["application/pdf"]);
    expect(acceptedMimeType(documents, "application/octet-stream", "film.mkv")).toBeNull();
    const images = new Set(["image/png"]);
    expect(acceptedMimeType(images, "", "film.mkv")).toBeNull();
  });
});

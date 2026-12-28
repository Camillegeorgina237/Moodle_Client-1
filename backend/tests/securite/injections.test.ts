import { describe, expect, it } from "vitest";
import { sanitizeHtmlContent } from "../../src/utils/html.js";
import { api, apiAs, createCourse } from "../helpers/api.js";
import { createTestProfile, dbOf } from "../helpers/db.js";

const login = (body: object, ip: string) => api("post", "/auth/login").set("X-Forwarded-For", ip).send(body);

describe("Injection dans les requêtes à la base", () => {
  it("la connexion ne se contourne pas avec du SQL", async () => {
    const p = await createTestProfile();
    for (const username of ["' OR '1'='1", `${p.username}' --`, `${p.username}"; DROP TABLE Profile; --`]) {
      expect((await login({ username, clientPassword: "' OR '1'='1" }, "10.1.0.1")).status).toBe(401);
    }
    expect((await login({ username: p.username, clientPassword: p.password }, "10.1.0.1")).status).toBe(200);
  });

  it("un mot de passe qui n'est pas du texte est refusé", async () => {
    const p = await createTestProfile();
    for (const clientPassword of [{ not: "" }, ["x"], true, 1]) {
      const res = await login({ username: p.username, clientPassword }, "10.1.0.2");
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.body).not.toHaveProperty("token");
    }
  });

  it("un identifiant qui n'est pas du texte est refusé, même avec un email à côté", async () => {
    const p = await createTestProfile();
    // Objet compris par Prisma comme un filtre « contient »
    const res = await login({ username: { contains: p.username }, email: "leurre", clientPassword: p.password }, "10.1.0.3");
    expect(res.body).not.toHaveProperty("token");
    expect(res.status).toBe(400);
  });
});

describe("Scripts cachés dans du HTML", () => {
  it.each([
    ["balise svg", '<svg onload="alert(1)"></svg>'],
    ["image cassée", '<img src=x onerror=alert(1)>'],
    ["cadre", '<iframe src="https://pirate.test"></iframe>'],
    ["cadre srcdoc", '<iframe srcdoc="<script>alert(1)</script>"></iframe>'],
    ["formulaire", '<form action="https://pirate.test"><input name="mdp"><button>OK</button></form>'],
    ["feuille de style", "<style>body{display:none}</style>"],
    ["attribut style", '<p style="position:fixed;inset:0">x</p>'],
    ["javascript: en majuscules", '<a href="JaVaScRiPt:alert(1)">x</a>'],
    ["javascript: avec tabulation", '<a href="java&#9;script:alert(1)">x</a>'],
    ["javascript: en entités", '<a href="&#106;avascript:alert(1)">x</a>'],
    ["lien data:", '<a href="data:text/html,<script>alert(1)</script>">x</a>'],
    ["image data:", '<img src="data:image/svg+xml;base64,PHN2Zz4=">'],
    ["balises imbriquées", "<scr<script>ipt>alert(1)</scr</script>ipt>"],
    ["math", '<math><mtext><img src=x onerror="alert(1)"></mtext></math>'],
    ["redirection meta", '<meta http-equiv="refresh" content="0;url=https://pirate.test">'],
  ])("neutralise : %s", (_nom, html) => {
    // On relit le résultat comme le navigateur : seules les vraies balises comptent
    const balises = (sanitizeHtmlContent(html) ?? "").match(/<[^>]*>/g)?.join("") ?? "";
    expect(balises).not.toMatch(/<\s*(script|svg|math|iframe|form|input|button|style|meta)/i);
    expect(balises).not.toMatch(/\son\w+\s*=|style\s*=|javascript|data:|srcdoc/i);
  });

  it("nettoie le résumé d'un cours et la consigne d'une activité avant de les enregistrer", async () => {
    const prof = await createTestProfile({ role: "TEACHER" });
    const html = '<p>Bonjour</p><img src=x onerror="alert(1)"><script>alert(1)</script>';
    const { body } = await apiAs(prof, "post", "/courses").send({ title: "Réseaux", summary: html });
    const section = await dbOf(prof).section.findFirstOrThrow({ where: { courseId: body.course.id } });
    const res = await apiAs(prof, "post", `/modules/courses/${body.course.id}/sections/${section.id}`)
      .field("modType", "assign").field("name", "TP").field("intro", html);
    expect(res.status).toBe(201);

    const cours = await dbOf(prof).course.findUniqueOrThrow({ where: { id: body.course.id } });
    const devoir = await dbOf(prof).assignment.findFirstOrThrow();
    for (const texte of [cours.summary, devoir.intro]) {
      expect(texte).toContain("<p>Bonjour</p>");
      expect(texte).not.toMatch(/script|onerror/i);
    }
  });

  it("n'accepte que des liens http(s) dans une activité URL", async () => {
    const prof = await createTestProfile({ role: "TEACHER" });
    const cours = await createCourse(prof);
    const section = await dbOf(prof).section.create({ data: { courseId: cours.id, name: "S", sectionIndex: 0 } });
    const ajouter = (externalUrl: string) =>
      apiAs(prof, "post", `/modules/courses/${cours.id}/sections/${section.id}`)
        .field("modType", "url").field("name", "Lien").field("externalUrl", externalUrl);
    for (const lien of ["javascript:alert(document.cookie)", " JavaScript:alert(1)", "data:text/html,x", "file:///etc/passwd", "exemple.com"]) {
      expect((await ajouter(lien)).status).toBe(400);
    }
    expect(await dbOf(prof).externalUrl.count()).toBe(0);
    expect((await ajouter("https://exemple.com/page?a=1")).status).toBe(201);
  });
});

describe("Messages d'erreur", () => {
  const INTERNE = /prisma|invocation|node_modules|\.ts:|SQLITE/i;

  it.each([
    ["get", "/courses/ID"], ["get", "/courses/ID/files"], ["get", "/courses/ID/sections"],
    ["get", "/files/ID/serve"], ["post", "/files/ID/download"], ["put", "/submissions/ID/grade"],
    ["put", "/events/ID"], ["delete", "/events/ID"], ["post", "/modules/courses/ID/sections/1"],
  ] as const)("%s %s : 400 si l'identifiant est invalide, sans détail interne", async (methode, chemin) => {
    const prof = await createTestProfile({ role: "TEACHER" });
    for (const id of ["abc", "1abc", "-1", "1.5", "99999999999"]) {
      const res = await apiAs(prof, methode, chemin.replace("ID", id)).send(methode === "get" ? undefined : { name: "x", grade: 1 });
      expect(res.status).toBe(400);
      expect(JSON.stringify(res.body)).not.toMatch(INTERNE);
    }
  });

  it("téléchargement groupé et filtres du calendrier : pas de détail interne non plus", async () => {
    const p = await createTestProfile();
    const lot = await apiAs(p, "post", "/files/download-bulk").send({ fileIds: ["abc", { gt: 0 }] });
    expect(lot.status).toBe(207);
    expect(lot.body.errors).toHaveLength(2);
    expect(JSON.stringify(lot.body)).not.toMatch(INTERNE);
    expect((await apiAs(p, "get", "/events?courseId=abc")).status).toBe(400);
  });

  it("un champ qui n'est pas du texte est refusé (400)", async () => {
    const prof = await createTestProfile({ role: "TEACHER" });
    for (const corps of [{ title: { a: 1 } }, { title: "Réseaux", summary: { a: 1 } }, { title: "Réseaux", shortName: ["x"] }]) {
      const res = await apiAs(prof, "post", "/courses").send(corps);
      expect(res.status).toBe(400);
      expect(JSON.stringify(res.body)).not.toMatch(INTERNE);
    }
    expect(await dbOf(prof).course.count()).toBe(0);
  });

  it("une panne de la base à la création d'un cours reste une erreur générique", async () => {
    const prof = await createTestProfile({ role: "TEACHER" });
    // Trop grand pour un entier de la base : l'erreur vient de Prisma, après les contrôles
    const res = await apiAs(prof, "post", "/courses").send({ title: "Réseaux", categoryId: 1e20 });
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: "Internal server error" });
  });
});

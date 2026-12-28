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

  // FAILLE CONNUE : validateLogin accepte un username objet si un email est aussi envoyé
  it.fails("un identifiant qui n'est pas du texte est refusé, même avec un email à côté", async () => {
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

  // FAILLE CONNUE : externalUrl est enregistré sans vérifier http(s), puis ouvert par le frontend
  it.fails("refuse un lien javascript: dans une activité URL", async () => {
    const prof = await createTestProfile({ role: "TEACHER" });
    const cours = await createCourse(prof);
    const section = await dbOf(prof).section.create({ data: { courseId: cours.id, name: "S", sectionIndex: 0 } });
    const res = await apiAs(prof, "post", `/modules/courses/${cours.id}/sections/${section.id}`)
      .field("modType", "url").field("name", "Lien").field("externalUrl", "javascript:alert(document.cookie)");
    expect(res.status).toBe(400);
  });
});

describe("Messages d'erreur", () => {
  it("une erreur interne ne montre ni requête Prisma ni chemin du serveur", async () => {
    const prof = await createTestProfile({ role: "TEACHER" });
    const cours = await createCourse(prof);
    const reponses = [
      await apiAs(prof, "get", "/courses/abc"),
      await apiAs(prof, "get", "/files/abc/serve"),
      await apiAs(prof, "put", "/submissions/abc/grade").send({ grade: 1 }),
      await apiAs(prof, "post", `/courses/${cours.id}/sections`).send({ name: { a: 1 } }),
    ];
    for (const res of reponses) {
      expect(JSON.stringify(res.body)).not.toMatch(/prisma|invocation|node_modules|\.ts:|SQLITE/i);
    }
  });

  // FAILLE CONNUE : createLocalCourse renvoie le message brut de l'erreur Prisma
  it.fails("un titre de cours qui n'est pas du texte ne montre pas la requête Prisma", async () => {
    const prof = await createTestProfile({ role: "TEACHER" });
    const res = await apiAs(prof, "post", "/courses").send({ title: { a: 1 }, shortName: "x" });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(res.body)).not.toMatch(/prisma|invocation|node_modules|\.ts:|SQLITE/i);
  });
});

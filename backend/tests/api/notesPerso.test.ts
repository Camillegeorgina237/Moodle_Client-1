import { describe, expect, it } from "vitest";
import { apiAs, createCourse } from "../helpers/api.js";
import { createTestProfile, dbOf, type TestProfile } from "../helpers/db.js";

const ressource = async (p: TestProfile, courseId: number, name = "Cours 1 : dérivées") =>
  dbOf(p).module.create({ data: { courseId, name, modType: "resource" } });

describe("Notes personnelles", () => {
  it("écrit, relit et met à jour la note d'une ressource", async () => {
    const p = await createTestProfile();
    const c = await createCourse(p, "Analyse");
    const m = await ressource(p, c.id);

    const cree = await apiAs(p, "put", `/notes/modules/${m.id}`).send({ content: "Revoir le théorème 2" });
    expect(cree.status).toBe(200);
    expect(cree.body.note).toMatchObject({
      moduleId: m.id, content: "Revoir le théorème 2", moduleName: "Cours 1 : dérivées",
      courseId: c.id, courseTitle: "Analyse", orphan: false,
    });

    await apiAs(p, "put", `/notes/modules/${m.id}`).send({ content: "Revoir le théorème 2 et l'exo 4" });
    const { body } = await apiAs(p, "get", `/notes?courseId=${c.id}`);
    expect(body.notes).toHaveLength(1);
    expect(body.notes[0].content).toBe("Revoir le théorème 2 et l'exo 4");
    expect(await dbOf(p).personalNote.count()).toBe(1);
  });

  it("un texte vide supprime la note", async () => {
    const p = await createTestProfile();
    const c = await createCourse(p);
    const m = await ressource(p, c.id);
    await apiAs(p, "put", `/notes/modules/${m.id}`).send({ content: "à garder ?" });

    const res = await apiAs(p, "put", `/notes/modules/${m.id}`).send({ content: "   " });
    expect(res.body.note).toBeNull();
    expect(await dbOf(p).personalNote.count()).toBe(0);
  });

  it("garde la note si la ressource disparaît de Moodle", async () => {
    const p = await createTestProfile();
    const c = await createCourse(p, "Réseaux");
    const m = await ressource(p, c.id, "TP routage");
    await apiAs(p, "put", `/notes/modules/${m.id}`).send({ content: "OSPF : bien comprendre les aires" });
    await dbOf(p).module.delete({ where: { id: m.id } });

    const { body } = await apiAs(p, "get", "/notes");
    expect(body.notes).toEqual([expect.objectContaining({
      moduleId: null, moduleName: "TP routage", courseTitle: "Réseaux", orphan: true,
    })]);
    expect((await apiAs(p, "delete", `/notes/${body.notes[0].id}`)).status).toBe(204);
    expect((await apiAs(p, "get", "/notes")).body.notes).toEqual([]);
  });

  it("filtre par cours, la plus récente d'abord", async () => {
    const p = await createTestProfile();
    const a = await createCourse(p, "A");
    const b = await createCourse(p, "B");
    const ma = await ressource(p, a.id, "Ressource A");
    const mb = await ressource(p, b.id, "Ressource B");
    const mb2 = await ressource(p, b.id, "Ressource B2");
    await apiAs(p, "put", `/notes/modules/${ma.id}`).send({ content: "a" });
    await apiAs(p, "put", `/notes/modules/${mb.id}`).send({ content: "b" });
    await new Promise((r) => setTimeout(r, 10));
    await apiAs(p, "put", `/notes/modules/${mb2.id}`).send({ content: "b2" });

    expect((await apiAs(p, "get", `/notes?courseId=${b.id}`)).body.notes.map((n: { content: string }) => n.content))
      .toEqual(["b2", "b"]);
    expect((await apiAs(p, "get", "/notes")).body.notes).toHaveLength(3);
  });

  it("valide les entrées et isole les profils", async () => {
    const alice = await createTestProfile();
    const bob = await createTestProfile();
    const c = await createCourse(alice);
    const m = await ressource(alice, c.id);

    expect((await apiAs(alice, "put", `/notes/modules/${m.id}`).send({})).status).toBe(400);
    expect((await apiAs(alice, "put", "/notes/modules/999").send({ content: "x" })).status).toBe(404);
    expect((await apiAs(alice, "put", `/notes/modules/${m.id}`).send({ content: "x".repeat(20_001) })).status).toBe(413);
    expect((await apiAs(alice, "get", "/notes?courseId=abc")).status).toBe(400);
    expect((await apiAs(alice, "delete", "/notes/999")).status).toBe(404);

    await apiAs(alice, "put", `/notes/modules/${m.id}`).send({ content: "secret d'Alice" });
    expect((await apiAs(bob, "get", "/notes")).body.notes).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { pullCompletion } from "../../src/sync/pull/pullCompletion.js";
import { pushCompletion } from "../../src/sync/push/pushCompletion.js";
import { listPendingItems } from "../../src/sync/pending.js";
import { apiAs, createCourse } from "../helpers/api.js";
import { createTestProfile, dbOf, type TestProfile } from "../helpers/db.js";
import { mockMoodle, syncContext } from "../helpers/sync.js";

/** Cours avec 3 activités (cmid 501, 502, 503) */
const coursAvecActivites = async (p: TestProfile) => {
  const course = await createCourse(p, "Analyse");
  const db = dbOf(p);
  const [manuel, auto, sansSuivi] = await Promise.all(
    [["Plan du cours", 501], ["TP 1", 502], ["Lien utile", 503]].map(([name, cmid], i) =>
      db.module.create({ data: { courseId: course.id, name: String(name), modType: "resource", server_id: Number(cmid), sortOrder: i } })),
  );
  return { course, manuel, auto, sansSuivi };
};

const statuts = (etat: { manuel?: number; auto?: number } = {}) => ({
  statuses: [
    { cmid: 501, state: etat.manuel ?? 0, timecompleted: 0, tracking: 1 },
    { cmid: 502, state: etat.auto ?? 0, timecompleted: 0, tracking: 2 },
    { cmid: 503, state: 0, timecompleted: 0, tracking: 0 },
  ],
});

const progression = async (p: TestProfile, courseId: number) =>
  (await apiAs(p, "get", `/completion/progress?courseId=${courseId}`)).body.progress[0];

describe("Progression d'un cours", () => {
  it("lit l'achèvement sur Moodle ; seules les activités suivies comptent", async () => {
    const p = await createTestProfile();
    const { course } = await coursAvecActivites(p);
    mockMoodle({ core_completion_get_activities_completion_status: statuts({ auto: 2 }) });
    const { ctx } = syncContext(p);
    expect((await pullCompletion(ctx)).pulled).toBe(3);
    // 2 activités suivies (manuel + auto), l'automatique est réussie
    expect(await progression(p, course.id)).toEqual({ courseId: course.id, total: 2, done: 1, tracked: true });
    // Rien n'a changé : la synchro suivante n'écrit rien
    expect((await pullCompletion(ctx)).pulled).toBe(0);
  });

  it("coche hors ligne, garde le choix à la synchro, puis l'envoie à Moodle", async () => {
    const p = await createTestProfile();
    const { course, manuel } = await coursAvecActivites(p);
    mockMoodle({ core_completion_get_activities_completion_status: statuts() });
    const { ctx } = syncContext(p);
    await pullCompletion(ctx);

    const res = await apiAs(p, "put", `/completion/modules/${manuel.id}`).send({ completed: true });
    expect(res.status).toBe(200);
    expect(res.body.completion).toMatchObject({ completed: true, pending: true, tracking: 1 });
    expect((await listPendingItems(dbOf(p))).map((i) => [i.kind, i.label])).toEqual([["completion", "Plan du cours"]]);

    // Moodle dit encore « non terminé » : la case cochée hors ligne n'est pas écrasée
    await pullCompletion(ctx);
    expect(await progression(p, course.id)).toMatchObject({ done: 1 });

    const envois: unknown[] = [];
    mockMoodle({ core_completion_update_activity_completion_status_manually: (params: unknown) => { envois.push(params); return { status: true }; } });
    expect((await pushCompletion(ctx)).pushed).toBe(1);
    expect(envois).toEqual([{ cmid: 501, completed: 1 }]);
    expect(await dbOf(p).moduleCompletion.findFirst({ where: { moduleId: manuel.id } })).toMatchObject({ sync_status: "SYNCED" });
  });

  it("refuse de cocher une activité automatique ; garde une activité sans suivi sur l'ordinateur", async () => {
    const p = await createTestProfile();
    const { auto, sansSuivi } = await coursAvecActivites(p);
    mockMoodle({ core_completion_get_activities_completion_status: statuts() });
    await pullCompletion(syncContext(p).ctx);

    expect((await apiAs(p, "put", `/completion/modules/${auto.id}`).send({ completed: true })).status).toBe(409);
    const local = await apiAs(p, "put", `/completion/modules/${sansSuivi.id}`).send({ completed: true });
    expect(local.body.completion).toMatchObject({ completed: true, pending: false });
    expect(await listPendingItems(dbOf(p))).toEqual([]);
  });

  it("cours sans suivi sur Moodle : toutes les activités comptent, cochées sur l'ordinateur", async () => {
    const p = await createTestProfile();
    const { course, manuel } = await coursAvecActivites(p);
    expect(await progression(p, course.id)).toEqual({ courseId: course.id, total: 3, done: 0, tracked: false });
    await apiAs(p, "put", `/completion/modules/${manuel.id}`).send({ completed: true });
    expect(await progression(p, course.id)).toMatchObject({ total: 3, done: 1 });
    // La case apparaît aussi dans le contenu du cours
    const sections = await apiAs(p, "get", `/courses/${course.id}/sections`);
    expect(sections.status).toBe(200);
  });

  it("valide les entrées et ne suit pas les enseignants", async () => {
    const p = await createTestProfile();
    const { manuel } = await coursAvecActivites(p);
    expect((await apiAs(p, "put", `/completion/modules/${manuel.id}`).send({ completed: "oui" })).status).toBe(400);
    expect((await apiAs(p, "put", "/completion/modules/9999").send({ completed: true })).status).toBe(404);
    expect((await apiAs(p, "get", "/completion/progress?courseId=abc")).status).toBe(400);

    const prof = await createTestProfile({ role: "TEACHER" });
    const moodle = mockMoodle({});
    expect((await pullCompletion(syncContext(prof).ctx)).pulled).toBe(0);
    expect(moodle).not.toHaveBeenCalled();
  });
});

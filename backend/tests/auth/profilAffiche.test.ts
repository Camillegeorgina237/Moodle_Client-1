import { describe, expect, it } from "vitest";
import { pullProfile } from "../../src/sync/pull/pullProfile.js";
import { pushProfile } from "../../src/sync/push/pushProfile.js";
import { api, apiAs } from "../helpers/api.js";
import { createTestProfile, dbOf } from "../helpers/db.js";
import { mockMoodle, syncContext } from "../helpers/sync.js";

const PNG_1PX =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

const carteDu = async (username: string) =>
  ((await api("get", "/auth/profiles")).body.profiles as { username: string; name: string; avatar: string | null }[])
    .find((x) => x.username === username);

const siteInfo = (fullname: string, userid: number) => ({ fullname, userid, siteurl: "http://moodle.test", functions: [] });

describe("Nom et photo du profil", () => {
  it("l'écran « Qui se connecte ? » montre le nouveau nom et la photo", async () => {
    const p = await createTestProfile();
    await apiAs(p, "patch", "/auth/me").send({ name: "Nouveau Nom" });
    await apiAs(p, "put", "/auth/me/avatar").send({ image: PNG_1PX });
    expect(await carteDu(p.username)).toMatchObject({ name: "Nouveau Nom", avatar: PNG_1PX });

    await apiAs(p, "delete", "/auth/me/avatar");
    expect((await carteDu(p.username))?.avatar).toBeNull();
    // Et ils restent après une reconnexion
    const me = await apiAs(p, "get", "/auth/me");
    expect(me.body.user.name).toBe("Nouveau Nom");
  });

  it("garder le même nom ne crée rien à envoyer à Moodle", async () => {
    const p = await createTestProfile();
    const { name } = (await apiAs(p, "get", "/auth/me")).body.user;
    const res = await apiAs(p, "patch", "/auth/me").send({ name });
    expect(res.body.user.syncStatus).toBe("SYNCED");
  });

  it("la synchro ne remet pas l'ancien nom Moodle par-dessus le nom choisi", async () => {
    const p = await createTestProfile();
    const db = dbOf(p);
    await db.localUser.update({ where: { id: p.id }, data: { serverName: "Nom Moodle", name: "Nom Moodle" } });
    await apiAs(p, "patch", "/auth/me").send({ name: "Dany" });

    // Envoi : Moodle enregistre le nom à sa façon (prénom = nom quand il n'y a qu'un mot)
    mockMoodle({
      local_offline_sync_update_own_profile: {},
      core_webservice_get_site_info: siteInfo("Dany Dany", 1000),
    });
    const { ctx } = syncContext(p);
    expect((await pushProfile(ctx)).pushed).toBe(1);
    expect((await pullProfile(ctx)).pulled).toBe(0);
    expect((await db.localUser.findFirst())?.name).toBe("Dany");

    // Envoi impossible (plugin absent) : le nom local reste aussi
    await apiAs(p, "patch", "/auth/me").send({ name: "Daniel" });
    mockMoodle({ core_webservice_get_site_info: siteInfo("Dany Dany", 1000) });
    await pushProfile(ctx);
    await pullProfile(ctx);
    expect((await db.localUser.findFirst())).toMatchObject({ name: "Daniel", sync_status: "PENDING_PUSH" });
  });

  it("un nom changé sur Moodle est bien repris, aussi sur l'écran des profils", async () => {
    const p = await createTestProfile();
    await dbOf(p).localUser.update({ where: { id: p.id }, data: { serverName: "Ancien", name: "Ancien" } });
    mockMoodle({ core_webservice_get_site_info: siteInfo("Changé Sur Moodle", 1000) });
    const { ctx } = syncContext(p);
    expect((await pullProfile(ctx)).pulled).toBe(1);
    expect((await dbOf(p).localUser.findFirst())?.name).toBe("Changé Sur Moodle");
    expect((await carteDu(p.username))?.name).toBe("Changé Sur Moodle");
  });
});

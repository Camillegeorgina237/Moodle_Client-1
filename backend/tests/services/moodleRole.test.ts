import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveMoodleRole } from "../../src/services/moodleRole.service.js";
import type { MoodleSiteInfo } from "../../src/types/moodle.js";
import { mockMoodle } from "../helpers/sync.js";

const site = { userid: 5 } as MoodleSiteInfo;
const refus = new Error("accès refusé");
const options = (name: string, available: boolean) => ({ courses: [{ id: 1, options: [{ name, available }] }] });

beforeEach(() => void vi.spyOn(console, "warn").mockImplementation(() => undefined));

describe("Rôle calculé depuis Moodle", () => {
  it("administrateur du site → ADMIN", async () => {
    expect((await resolveMoodleRole("t", { ...site, userissiteadmin: true })).role).toBe("ADMIN");
  });

  it("aucun cours → STUDENT", async () => {
    mockMoodle({ core_enrol_get_users_courses: [] });
    expect((await resolveMoodleRole("t", site)).role).toBe("STUDENT");
  });

  it("droits d'édition sur un cours → TEACHER", async () => {
    mockMoodle({
      core_enrol_get_users_courses: [{ id: 1 }],
      core_course_get_user_administration_options: options("update", true),
    });
    expect(await resolveMoodleRole("t", site)).toEqual({ role: "TEACHER", source: "admin-options" });
  });

  it("repli sur les rôles du cours si Moodle refuse la première fonction", async () => {
    mockMoodle({
      core_enrol_get_users_courses: [{ id: 1 }],
      core_course_get_user_administration_options: refus,
      core_enrol_get_enrolled_users: [
        { id: 4, roles: [{ shortname: "student" }] },
        { id: 5, roles: [{ shortname: "editingteacher" }] },
      ],
    });
    expect(await resolveMoodleRole("t", site)).toEqual({ role: "TEACHER", source: "course-roles" });
  });

  it("le rôle enseignant d'un AUTRE participant ne compte pas", async () => {
    mockMoodle({
      core_enrol_get_users_courses: [{ id: 1 }],
      core_course_get_user_administration_options: options("update", false),
      core_enrol_get_enrolled_users: [
        { id: 4, roles: [{ shortname: "editingteacher" }] },
        { id: 5, roles: [{ shortname: "student" }] },
      ],
    });
    expect((await resolveMoodleRole("t", site)).role).toBe("STUDENT");
  });

  it("Moodle injoignable → rôle inconnu, jamais STUDENT par défaut", async () => {
    mockMoodle({ core_enrol_get_users_courses: refus });
    expect((await resolveMoodleRole("t", site)).role).toBeNull();
    mockMoodle({
      core_enrol_get_users_courses: [{ id: 1 }],
      core_course_get_user_administration_options: refus,
      core_enrol_get_enrolled_users: refus,
    });
    expect((await resolveMoodleRole("t", site)).role).toBeNull();
  });
});

// Lance une étape de synchronisation (pull ou push) seule, avec un Moodle simulé.
import { EventEmitter } from "node:events";
import { vi } from "vitest";
import { moodleFetch, type MoodleParams } from "../../src/config/moodleApi.js";
import type { StepProgressEvent, SyncContext } from "../../src/sync/types.js";
import { dbOf, type TestProfile } from "./db.js";

export const SERVERTIME = 1_800_000_000;

type Answers = Record<string, unknown | ((params: MoodleParams) => unknown)>;

/**
 * Réponses de Moodle par fonction du service web. Une valeur Error est levée ;
 * une fonction non prévue fait échouer l'appel, comme un Moodle qui la refuse.
 */
export const mockMoodle = (answers: Answers) => {
  const mock = vi.mocked(moodleFetch);
  mock.mockImplementation(async (wsfunction, params = {}) => {
    if (!(wsfunction in answers)) throw new Error(`Fonction Moodle non simulée : ${wsfunction}`);
    const answer = answers[wsfunction];
    const data = typeof answer === "function" ? answer(params) : answer;
    if (data instanceof Error) throw data;
    return { data, servertime: SERVERTIME } as never;
  });
  return mock;
};

/** Contexte passé aux étapes, et liste des événements qu'elles émettent */
export const syncContext = (p: TestProfile): { ctx: SyncContext; events: StepProgressEvent[] } => {
  const emitter = new EventEmitter();
  const events: StepProgressEvent[] = [];
  emitter.on("progress", (e: StepProgressEvent) => events.push(e));
  return {
    events,
    ctx: {
      prisma: dbOf(p),
      token: "test-moodle-token",
      userId: p.id,
      moodleUserId: 1000 + Number(p.username.replace("user", "")),
      role: p.role,
      cursor: 0,
      servertime: SERVERTIME,
      emitter,
    },
  };
};

import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import SyncHistory from "@/pages/app/SyncHistory";
import { SYNC_REQUEST_EVENT } from "@/config/events";
import { describeSyncError, syncLogOutcome } from "@/utils/syncHistory";
import { mockApi } from "../helpers/api";
import { renderAvecSession } from "../helpers/render";

const session = { user: { id: 1, name: "Amina", role: "STUDENT" }, isMoodleOnline: true };
const ilYa = (min) => new Date(Date.now() - min * 60000).toISOString();

const logs = [
  { id: 4, status: "FAILED", startedAt: ilYa(5), finishedAt: ilYa(5), pushed: 0, pulled: 0, conflicts: 0, errorMessage: "Moodle server is not reachable. Check your connection." },
  { id: 3, status: "SUCCESS", startedAt: ilYa(60), finishedAt: ilYa(59), pushed: 1, pulled: 0, conflicts: 0, errorMessage: "2 élément(s) non envoyé(s) : submission #4 (refus)" },
  { id: 2, status: "INTERRUPTED", startedAt: ilYa(120), finishedAt: null, pushed: 0, pulled: 0, conflicts: 0, errorMessage: null },
  { id: 1, status: "SUCCESS", startedAt: ilYa(600), finishedAt: ilYa(599), pushed: 3, pulled: 120, conflicts: 0, errorMessage: null },
];
const pending = [
  { kind: "submission", id: 4, label: "TP Newton", detail: "SUBMITTED", courseTitle: "Analyse numérique", status: "PENDING_PUSH", updatedAt: ilYa(10) },
  { kind: "event", id: 9, label: "Révisions", detail: "deleted", courseTitle: null, status: "CONFLICT", updatedAt: ilYa(30) },
];

describe("Synchronisation : lecture des journaux", () => {
  it("classe chaque synchro", () => {
    expect(logs.map(syncLogOutcome)).toEqual(["failed", "partial", "interrupted", "success"]);
  });

  it("explique les erreurs en clair", () => {
    expect(describeSyncError(logs[0].errorMessage).key).toBe("syncPage.errors.unreachable");
    expect(describeSyncError(logs[1].errorMessage)).toEqual({ key: "syncPage.errors.notSent", values: { count: 2 } });
    expect(describeSyncError("Moodle token expired. Refresh it").key).toBe("syncPage.errors.token");
    expect(describeSyncError("boom").key).toBe("syncPage.errors.generic");
  });
});

describe("Page Synchronisation", () => {
  it("montre ce qui attend, l'historique et l'échec récent", async () => {
    mockApi({ "GET /sync/logs": { logs }, "GET /sync/pending": { items: pending } });
    renderAvecSession(<SyncHistory />, session, { route: "/app/sync" });

    const alerte = await screen.findByRole("alert");
    expect(within(alerte).getByText("La dernière synchronisation a échoué")).toBeInTheDocument();
    expect(within(alerte).getByText(/Moodle n'a pas répondu/)).toBeInTheDocument();

    expect(screen.getByText("TP Newton")).toBeInTheDocument();
    expect(screen.getByText("Devoir · rendu · Analyse numérique")).toBeInTheDocument();
    expect(screen.getByText("Événement · suppression")).toBeInTheDocument();
    expect(screen.getByText("Conflit")).toBeInTheDocument();

    expect(screen.getByText("Réussie, avec des éléments non envoyés")).toBeInTheDocument();
    expect(screen.getByText(/2 éléments n'ont pas pu être envoyés/)).toBeInTheDocument();
    expect(screen.getByText("Synchronisation interrompue")).toBeInTheDocument();
    expect(screen.getByText("120 reçus")).toBeInTheDocument();
  });

  it("« Synchroniser maintenant » demande une synchro à la navbar", async () => {
    mockApi({ "GET /sync/logs": { logs: [] }, "GET /sync/pending": { items: [] } });
    const demande = vi.fn();
    window.addEventListener(SYNC_REQUEST_EVENT, demande);
    renderAvecSession(<SyncHistory />, session, { route: "/app/sync" });

    expect(await screen.findByText("Tout est envoyé à Moodle.")).toBeInTheDocument();
    expect(screen.getByText("Aucune synchronisation pour l'instant.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Synchroniser maintenant" }));
    expect(demande).toHaveBeenCalledTimes(1);
    window.removeEventListener(SYNC_REQUEST_EVENT, demande);
  });

  it("hors ligne : impossible de lancer une synchro", async () => {
    mockApi({ "GET /sync/logs": { logs: [] }, "GET /sync/pending": { items: [] } });
    renderAvecSession(<SyncHistory />, { ...session, isMoodleOnline: false }, { route: "/app/sync" });
    await screen.findByText("Tout est envoyé à Moodle.");
    expect(screen.getByRole("button", { name: "Synchroniser maintenant" })).toBeDisabled();
  });
});

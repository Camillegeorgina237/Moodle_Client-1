import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "sonner";
import CalendarExportDialog from "@/components/calendar/CalendarExportDialog";
import { mockApi } from "../helpers/api";
import { renderAvecSession } from "../helpers/render";

const session = { user: { id: 1, name: "Amina", role: "STUDENT", moodleUserId: 7 }, isOnline: true };
const dans = (jours) => Math.floor(Date.now() / 1000) + jours * 86400;

describe("Ajouter mes échéances à mon calendrier", () => {
  afterEach(() => vi.restoreAllMocks());

  it("compte les échéances et télécharge le fichier .ics", async () => {
    mockApi({
      "GET /courses": { courses: [{ id: 1, title: "Analyse numérique" }] },
      "GET /courses/1/assignments": { assignments: [
        { id: 21, server_id: 921, name: "TP 1", dueDate: dans(2), submissions: [] },
        { id: 22, server_id: 922, name: "TP 2", dueDate: dans(3), submissions: [{ moodleUserId: 7, state: "SUBMITTED" }] },
      ] },
      "GET /events": { events: [{ id: 1, server_id: 51, name: "Partiel", timeStart: dans(5), timeDuration: 7200, eventType: "course" }] },
    });
    const blobs = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => { blobs.push(blob); return "blob:ics"; });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const clic = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    renderAvecSession(<><CalendarExportDialog /><Toaster /></>, session);
    fireEvent.click(screen.getByRole("button", { name: "Ajouter à mon calendrier" }));
    expect(await screen.findByText(/1 devoir à venir · 1 événement/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("switch", { name: "Devoirs déjà rendus" }));
    expect(await screen.findByText(/2 devoirs à venir/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Télécharger le fichier .ics" }));
    expect(clic).toHaveBeenCalled();
    const contenu = await new Promise((resolve) => {
      const lecteur = new FileReader();
      lecteur.onload = () => resolve(lecteur.result);
      lecteur.readAsText(blobs[0]);
    });
    expect(contenu).toContain("UID:assign-921@moodle-client.local");
    expect(contenu).toContain("UID:event-51@moodle-client.local");
    expect(await screen.findByText("3 échéances exportées")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("rien à exporter : le bouton reste désactivé", async () => {
    mockApi({ "GET /courses": { courses: [] }, "GET /events": { events: [] } });
    renderAvecSession(<CalendarExportDialog />, session);
    fireEvent.click(screen.getByRole("button", { name: "Ajouter à mon calendrier" }));
    expect(await screen.findByText("Aucune échéance à venir.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Télécharger le fichier .ics" })).toBeDisabled();
  });
});

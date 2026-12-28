import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import ParticipantsList from "@/components/courses/ParticipantsList";

const liste = [
  { id: 1, moodleUserId: 2, fullname: "Paul Prof", role: "TEACHER", email: "paul@ecole.cm" },
  { id: 2, moodleUserId: 7, fullname: "Amina Tchoua", role: "STUDENT" },
  { id: 3, moodleUserId: 8, fullname: "Léa Ngono", role: "STUDENT", profileImageUrl: "http://moodle/theme/image.php/boost/core/1/u/f1" },
];

describe("Participants d'un cours", () => {
  it("étudiant : enseignants puis étudiants, se reconnaît, sans emails", () => {
    render(<ParticipantsList participants={liste} currentMoodleUserId={7} isTeacher={false} />);
    expect(within(screen.getByRole("region", { name: "Enseignants" })).getByText("Paul Prof")).toBeInTheDocument();
    const etudiants = within(screen.getByRole("region", { name: "Étudiants" }));
    expect(etudiants.getByText("Amina Tchoua")).toBeInTheDocument();
    expect(etudiants.getByText("(vous)")).toBeInTheDocument();
    expect(screen.queryByText("paul@ecole.cm")).toBeNull();
    // Silhouette Moodle par défaut : on garde les initiales
    expect(screen.getByText("LN")).toBeInTheDocument();
  });

  it("enseignant : voit les emails", () => {
    render(<ParticipantsList participants={liste} isTeacher />);
    expect(screen.getByRole("link", { name: "paul@ecole.cm" })).toHaveAttribute("href", "mailto:paul@ecole.cm");
  });

  it("explique une liste vide à l'étudiant", () => {
    render(<ParticipantsList participants={[]} isTeacher={false} />);
    expect(screen.getByText(/Moodle ne la rend pas visible aux étudiants/)).toBeInTheDocument();
  });

  it("recherche dans une longue liste, sans tenir compte des accents", async () => {
    const beaucoup = Array.from({ length: 12 }, (_, i) => ({ id: i + 10, moodleUserId: i + 10, fullname: `Élève ${i}`, role: "STUDENT" }));
    render(<ParticipantsList participants={[...liste, ...beaucoup]} isTeacher={false} />);
    await userEvent.setup().type(screen.getByRole("textbox", { name: "Rechercher un participant" }), "lea");
    expect(screen.getByText("Léa Ngono")).toBeInTheDocument();
    expect(screen.queryByText("Élève 3")).toBeNull();
  });
});

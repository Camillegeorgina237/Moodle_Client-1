import { screen } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import AuthGuard from "@/router/guards/AuthGuard";
import GuestGuard from "@/router/guards/GuestGuard";
import { useUserRole } from "@/hooks/useUserRole";
import { PATHS } from "@/router/paths";
import { renderAvecSession } from "../helpers/render";

const pages = (
  <Routes>
    <Route element={<AuthGuard />}>
      <Route path={PATHS.app.dashboard} element={<p>Tableau de bord</p>} />
      <Route path={PATHS.app.profile} element={<p>Mon profil</p>} />
    </Route>
    <Route element={<GuestGuard />}>
      <Route path={PATHS.auth.login} element={<p>Connexion</p>} />
    </Route>
  </Routes>
);
const aller = (route, session) => renderAvecSession(pages, session, { route });

describe("Accès aux pages", () => {
  it("un visiteur est renvoyé vers la connexion", () => {
    aller(PATHS.app.profile);
    expect(screen.getByText("Connexion")).toBeInTheDocument();
    expect(screen.getByTestId("adresse")).toHaveTextContent(PATHS.auth.login);
  });

  it("un utilisateur connecté accède à la page, et ne revoit pas la connexion", () => {
    const { unmount } = aller(PATHS.app.profile, { user: { role: "STUDENT" } });
    expect(screen.getByText("Mon profil")).toBeInTheDocument();
    unmount();
    aller(PATHS.auth.login, { user: { role: "STUDENT" } });
    expect(screen.getByText("Tableau de bord")).toBeInTheDocument();
  });

  it("pas de redirection tant que la session est en cours de vérification", () => {
    aller(PATHS.app.profile, { isLoading: true });
    expect(screen.getByTestId("adresse")).toHaveTextContent(PATHS.app.profile);
    expect(screen.queryByText("Mon profil")).not.toBeInTheDocument();
  });
});

describe("useUserRole", () => {
  function Role() {
    const { isStudent, isTeacher, isAdmin } = useUserRole();
    return <p>{JSON.stringify({ isStudent, isTeacher, isAdmin })}</p>;
  }
  it.each([
    ["STUDENT", { isStudent: true, isTeacher: false, isAdmin: false }],
    ["TEACHER", { isStudent: false, isTeacher: true, isAdmin: false }],
    ["ADMIN", { isStudent: false, isTeacher: true, isAdmin: true }],
  ])("%s", (role, attendu) => {
    renderAvecSession(<Role />, { user: { role } });
    expect(screen.getByText(JSON.stringify(attendu))).toBeInTheDocument();
  });
});

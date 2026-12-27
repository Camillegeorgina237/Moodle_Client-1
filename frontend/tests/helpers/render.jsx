import { render } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { AuthProvider } from "@/context/AuthContext";
import { AuthContext } from "@/context/AuthContext.store";

/** Affiche l'adresse courante, pour vérifier les redirections */
export function Adresse() {
  return <output data-testid="adresse">{useLocation().pathname}</output>;
}

/** Avec le vrai AuthProvider : à combiner avec mockApi() */
export const renderApp = (ui, { route = "/" } = {}) =>
  render(
    <MemoryRouter initialEntries={[route]}>
      <AuthProvider>
        {ui}
        <Adresse />
      </AuthProvider>
    </MemoryRouter>,
  );

/** Avec une session imposée : renderAvecSession(<Page />, { user: { role: "TEACHER" } }) */
export const renderAvecSession = (ui, session = {}, { route = "/" } = {}) =>
  render(
    <MemoryRouter initialEntries={[route]}>
      <AuthContext.Provider
        value={{ user: null, isLoading: false, isAuthenticated: Boolean(session.user), ...session }}
      >
        {ui}
        <Adresse />
      </AuthContext.Provider>
    </MemoryRouter>,
  );

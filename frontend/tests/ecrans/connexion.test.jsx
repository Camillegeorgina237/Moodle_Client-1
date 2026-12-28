import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ProfileSelectionScreen from "@/components/auth/ProfileSelectionScreen";
import { ThemeProvider } from "@/context/ThemeContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { useAuth } from "@/hooks/useAuth";
import fr from "@/i18n/locales/fr.json";
import { getLocalUser, getToken, setToken } from "@/utils/api.utils";
import { mockApi, status } from "../helpers/api";
import { renderApp } from "../helpers/render";

const alice = { id: 1, username: "alice", name: "Alice Martin", lastLoginAt: "2026-12-01T10:00:00Z" };
const bob = { id: 2, username: "bob", name: "Bob Durand", lastLoginAt: "2026-12-20T10:00:00Z" };
const base = {
  "GET /auth/profiles": { profiles: [alice, bob] },
  "GET /auth/moodle-status": { reachable: true },
};

function Session() {
  const { user, logout, isLoading } = useAuth();
  if (isLoading) return <p>Chargement</p>;
  return user ? <button onClick={logout}>Déconnecter {user.name}</button> : <p>Personne</p>;
}

const ouvrir = () =>
  renderApp(
    <ThemeProvider>
      <LanguageProvider>
        <ProfileSelectionScreen />
        <Session />
      </LanguageProvider>
    </ThemeProvider>,
    { route: "/login" },
  );

describe("Choix du profil et connexion", () => {
  const choisirAlice = async (user) => {
    ouvrir();
    await user.click(await screen.findByText("Alice Martin"));
    return within(await screen.findByRole("dialog"));
  };
  const saisir = async (user, dialog, motDePasse) => {
    await user.type(dialog.getByPlaceholderText("Mot de passe local"), motDePasse);
    await user.click(dialog.getByRole("button", { name: fr.login.signIn }));
  };

  it("affiche les profils, le dernier connecté en premier", async () => {
    mockApi(base);
    ouvrir();
    await screen.findByText("Alice Martin");
    expect(screen.getAllByText(/^@/).map((e) => e.textContent)).toEqual(["@bob", "@alice"]);
  });

  it("connecte et ouvre le tableau de bord", async () => {
    const user = userEvent.setup();
    const requetes = mockApi({
      ...base,
      "POST /auth/login": { token: "jeton", user: { ...alice, role: "TEACHER" } },
    });
    await saisir(user, await choisirAlice(user), "Password-123");

    await waitFor(() => expect(screen.getByTestId("adresse")).toHaveTextContent("/app"));
    expect(requetes.find((r) => r.cle === "POST /auth/login").body).toEqual({
      username: "alice", clientPassword: "Password-123",
    });
    expect(getToken()).toBe("jeton");
    expect(getLocalUser()).toMatchObject({ name: "Alice Martin" });
    expect(localStorage.getItem("user_role")).toBe("teacher");
  });

  it("mauvais mot de passe : message d'erreur, on reste sur la page", async () => {
    const user = userEvent.setup();
    mockApi({ ...base, "POST /auth/login": status(401, { error: "Invalid client password" }) });
    const dialog = await choisirAlice(user);
    await saisir(user, dialog, "faux");
    expect(await dialog.findByText(fr.login.wrongPassword)).toBeInTheDocument();
    expect(screen.getByTestId("adresse")).toHaveTextContent("/login");
    expect(getToken()).toBeNull();
  });
});

describe("Création d'un profil", () => {
  const remplir = async (user, confirmation) => {
    ouvrir();
    await user.click(await screen.findByText(fr.profileSelection.newProfile));
    const dialog = await screen.findByRole("dialog");
    // Par id : les libellés changent avec les traductions
    const champ = (id) => dialog.querySelector(`#${id}`);
    await user.type(champ("username"), "nadia");
    await user.type(champ("email"), "nadia@ecole.fr");
    await user.type(champ("moodlePassword"), "moodle-secret");
    await user.type(champ("localPassword"), "motdepasse");
    await user.type(champ("confirmLocalPassword"), confirmation);
    return dialog.querySelector('button[type="submit"]');
  };

  it("bloque l'envoi si les deux mots de passe locaux sont différents", async () => {
    mockApi(base);
    expect(await remplir(userEvent.setup(), "autrechose")).toBeDisabled();
  });

  it("envoie le bon formulaire au backend", async () => {
    const user = userEvent.setup();
    const requetes = mockApi({ ...base, "POST /auth/profiles": status(201, { token: "x", user: {} }) });
    await user.click(await remplir(user, "motdepasse"));
    await waitFor(() => expect(requetes.find((r) => r.cle === "POST /auth/profiles")?.body).toEqual({
      username: "nadia", email: "nadia@ecole.fr", serverPassword: "moodle-secret", clientPassword: "motdepasse",
    }));
  });

  it("explique l'erreur du backend (profil déjà créé)", async () => {
    const user = userEvent.setup();
    mockApi({ ...base, "POST /auth/profiles": status(409, { error: "A local profile already exists" }) });
    await user.click(await remplir(user, "motdepasse"));
    expect(await screen.findByText(fr.createProfile.exists)).toBeInTheDocument();
  });

  it("identifiants Moodle refusés : le dit clairement", async () => {
    const user = userEvent.setup();
    mockApi({ ...base, "POST /auth/profiles": status(502, { error: "Moodle error: Invalid login", errorcode: "invalidlogin" }) });
    await user.click(await remplir(user, "motdepasse"));
    expect(await screen.findByText(new RegExp(fr.errors.moodleCredentials.reason))).toBeInTheDocument();
  });
});

describe("Session", () => {
  const connecte = { ...base, "GET /auth/me": { user: { ...alice, role: "STUDENT" } } };

  it("reprend la session au rechargement, puis se déconnecte", async () => {
    setToken("jeton");
    mockApi(connecte);
    renderApp(<Session />, { route: "/app" });
    await userEvent.setup().click(await screen.findByRole("button", { name: "Déconnecter Alice Martin" }));
    expect(await screen.findByText("Personne")).toBeInTheDocument();
    expect(screen.getByTestId("adresse")).toHaveTextContent("/login");
    expect(getToken()).toBeNull();
  });

  it("revient à la connexion quand la session expire", async () => {
    setToken("jeton");
    mockApi(connecte);
    renderApp(<Session />, { route: "/app" });
    await screen.findByRole("button", { name: "Déconnecter Alice Martin" });
    act(() => void window.dispatchEvent(new CustomEvent("auth:session-expired")));
    expect(await screen.findByText("Personne")).toBeInTheDocument();
    expect(screen.getByTestId("adresse")).toHaveTextContent("/login");
  });

  it("prévient quand l'ordinateur est hors ligne", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    ouvrir();
    expect(await screen.findByText(fr.profileSelection.offlineDesc)).toBeInTheDocument();
  });
});

describe("Mot de passe local oublié", () => {
  const ouvrirOubli = async (user) => {
    ouvrir();
    await user.click(await screen.findByText("Alice Martin"));
    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: fr.login.forgotLink }));
    return dialog;
  };
  const remplir = async (user, dialog, moodle, nouveau, confirmation) => {
    await user.type(dialog.getByLabelText(fr.login.reset.moodlePassword), moodle);
    await user.type(dialog.getByLabelText(fr.login.reset.newPassword), nouveau);
    await user.type(dialog.getByLabelText(fr.login.reset.confirm), confirmation);
    await user.click(dialog.getByRole("button", { name: fr.login.reset.submit }));
  };

  it("avec le mot de passe Moodle : nouveau mot de passe local et connexion directe", async () => {
    const user = userEvent.setup();
    const requetes = mockApi({
      ...base,
      "POST /auth/profiles/reset-password": { token: "jeton-neuf", user: { ...alice, role: "STUDENT" } },
    });
    await remplir(user, await ouvrirOubli(user), "moodle-secret", "nouveau-mdp", "nouveau-mdp");

    await waitFor(() => expect(screen.getByTestId("adresse")).toHaveTextContent("/app"));
    expect(requetes.find((r) => r.cle === "POST /auth/profiles/reset-password").body).toEqual({
      username: "alice", serverPassword: "moodle-secret", newPassword: "nouveau-mdp",
    });
    expect(getToken()).toBe("jeton-neuf");
  });

  it("confirmation différente : message, aucune requête", async () => {
    const user = userEvent.setup();
    const requetes = mockApi(base);
    const dialog = await ouvrirOubli(user);
    await remplir(user, dialog, "moodle-secret", "nouveau-mdp", "autre-mdp");
    expect(await dialog.findByText(fr.login.reset.mismatch)).toBeInTheDocument();
    expect(requetes.some((r) => r.cle === "POST /auth/profiles/reset-password")).toBe(false);
  });

  it("compte Moodle d'une autre personne (403) : message clair", async () => {
    const user = userEvent.setup();
    mockApi({ ...base, "POST /auth/profiles/reset-password": status(403, { error: "mismatch" }) });
    const dialog = await ouvrirOubli(user);
    await remplir(user, dialog, "moodle-secret", "nouveau-mdp", "nouveau-mdp");
    expect(await dialog.findByText(fr.login.reset.wrongAccount)).toBeInTheDocument();
    expect(getToken()).toBeNull();
  });
});

describe("Nom et photo sur l'écran des profils", () => {
  const PHOTO = "data:image/png;base64,iVBORw0KGgo=";

  it("montre la photo du profil à la place des initiales", async () => {
    mockApi({ ...base, "GET /auth/profiles": { profiles: [{ ...alice, avatar: PHOTO }, bob] } });
    const { container } = ouvrir();
    await screen.findByText("Alice Martin");
    expect(container.querySelector(`img[src="${PHOTO}"]`)).not.toBeNull();
    // Bob n'a pas de photo : ses initiales restent
    expect(screen.getByText("BD")).toBeInTheDocument();
  });

  it("recharge la liste à la déconnexion (nom modifié pendant la session)", async () => {
    setToken("jeton");
    let nom = "Alice Martin";
    mockApi({
      ...base,
      "GET /auth/me": { user: { ...alice, role: "STUDENT" } },
      "GET /auth/profiles": () => ({ profiles: [{ ...alice, name: nom }] }),
    });
    ouvrir();
    const bouton = await screen.findByRole("button", { name: "Déconnecter Alice Martin" });
    nom = "Alice M.";
    await userEvent.setup().click(bouton);
    expect(await screen.findByText("Alice M.")).toBeInTheDocument();
    expect(getLocalUser()).toBeNull();
  });
});

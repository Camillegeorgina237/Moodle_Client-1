import { GuestGuard } from "@/router/guards/GuestGuard";

/**
 * Zone de connexion (écran « Qui se connecte ? »), sans navigation.
 * Un utilisateur déjà connecté est renvoyé vers l'application (GuestGuard,
 * qui affiche la page demandée via son <Outlet /> sinon).
 */
function AuthLayout() {
  return <GuestGuard />;
}

export default AuthLayout;

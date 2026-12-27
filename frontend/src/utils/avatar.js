// Avatar d'une personne (initiales + couleur), le même partout : choix du profil,
// fenêtre de connexion, navbar. La couleur dépend du nom, elle ne change donc pas.

/** « Amina Tchoua » → « AT » */
export function initialsFrom(name) {
  if (!name) return "?";
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

const AVATAR_GRADIENTS = [
  "from-[#4FA3D1] to-[#1E78B5]",
  "from-emerald-400 to-emerald-600",
  "from-violet-400 to-violet-600",
  "from-amber-400 to-amber-600",
  "from-rose-400 to-rose-600",
  "from-cyan-400 to-cyan-600",
];

/** Classes Tailwind du dégradé d'avatar (à combiner avec bg-linear-to-br) */
export function avatarColorFrom(name) {
  if (!name) return "from-primary/60 to-primary";
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
}

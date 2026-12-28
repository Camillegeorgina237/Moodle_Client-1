// Liens externes saisis par un enseignant ou reçus de Moodle.
const LINK_PROTOCOLS = ["http:", "https:", "ftp:", "mailto:"];

const protocolOf = (url) => {
  try {
    return new URL(url).protocol;
  } catch {
    return null;
  }
};

/** Adresse http(s) complète, acceptée par le backend pour une activité « URL » */
export const isHttpUrl = (url) => ["http:", "https:"].includes(protocolOf(url));

/**
 * Ouvre un lien externe dans un nouvel onglet. Un lien javascript: ou data: s'exécuterait
 * avec les droits de l'application : il est refusé (renvoie false).
 */
export function openExternalLink(url) {
  if (!LINK_PROTOCOLS.includes(protocolOf(url))) return false;
  window.open(url, "_blank", "noopener,noreferrer");
  return true;
}

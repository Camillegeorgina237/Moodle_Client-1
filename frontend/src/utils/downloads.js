import { getLocalUser } from "@/utils/api.utils";

/**
 * Fichiers téléchargés, mémorisés par profil : plusieurs personnes peuvent
 * utiliser le même ordinateur, chacune ne doit voir « Hors-ligne » que sur
 * les fichiers qu'elle a elle-même téléchargés.
 */
function storageKey() {
  const user = getLocalUser();
  return `downloadedFiles:${user?.id ?? user?.email ?? "anonyme"}`;
}

// Avant : une seule clé « downloadedFiles » pour tous les profils de l'ordinateur.
// Ses identifiants ne disent pas à quel profil ils appartiennent (chaque profil a sa
// propre base) : on ne la reprend pas, on la supprime. L'état réel vient du backend
// (getAllLocalFiles, appelé par CourseDetail).
const LEGACY_KEY = "downloadedFiles";

export function loadDownloadedFiles() {
  try {
    localStorage.removeItem(LEGACY_KEY);
    return new Set(JSON.parse(localStorage.getItem(storageKey())) ?? []);
  } catch {
    return new Set();
  }
}

export function saveDownloadedFiles(files) {
  localStorage.setItem(storageKey(), JSON.stringify([...files]));
}

/** Oublie des fichiers retirés du hors ligne (badge « Hors-ligne » à enlever) */
export function forgetDownloadedFiles(ids) {
  const files = loadDownloadedFiles();
  for (const id of ids) files.delete(id);
  saveDownloadedFiles(files);
  return files;
}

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

export function loadDownloadedFiles() {
  try {
    return new Set(JSON.parse(localStorage.getItem(storageKey())) ?? []);
  } catch {
    return new Set();
  }
}

export function saveDownloadedFiles(files) {
  localStorage.setItem(storageKey(), JSON.stringify([...files]));
}

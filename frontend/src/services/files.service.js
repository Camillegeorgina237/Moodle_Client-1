import apiClient from "@/client/apiClient";
import { API_CONFIG } from "@/config/api.config";
import { ENDPOINTS } from "@/config/endpoints";
import { toSafeBlob } from "@/utils/file.utils";

/**
 * Service pour gérer les fichiers
 * Communique avec l'API backend pour télécharger et servir les fichiers
 * Supporte le mode hors-ligne via IndexedDB
 */

// ─── Ancienne copie des fichiers dans le navigateur (IndexedDB) ─────────────
// Les fichiers étaient aussi copiés dans IndexedDB, rangés sous leur seul numéro.
// Chaque profil a sa propre base, avec des numéros qui repartent de 1 : sur un
// ordinateur partagé, un profil pouvait recevoir le fichier d'un autre, et cette
// copie n'était pas chiffrée. Le backend tourne sur la même machine et répond hors
// ligne : on sert les fichiers depuis lui seul et on efface l'ancienne base.
const LEGACY_DB_NAME = "MoodleFilesDB";
let legacyCleared = false;

export function clearLegacyFileCache() {
  if (legacyCleared || typeof indexedDB === "undefined") return;
  legacyCleared = true;
  try {
    indexedDB.deleteDatabase(LEGACY_DB_NAME);
  } catch {
    // Navigateur sans IndexedDB ou accès refusé : rien à effacer
  }
}
clearLegacyFileCache();

/**
 * Télécharge un fichier depuis le serveur Moodle vers le stockage local
 * @param {number} fileId - L'ID local du fichier
 * @returns {Promise<Object>} { message, localPath }
 */
export async function downloadFile(fileId) {
  if (!fileId) {
    throw new Error("fileId est requis");
  }

  try {
    const response = await apiClient.post(ENDPOINTS.files.download(fileId));
    return response;
  } catch (error) {
    console.error(`Erreur lors du téléchargement du fichier ${fileId}:`, error);
    throw error;
  }
}

/**
 * Sert un fichier depuis le stockage local (après téléchargement)
 * @param {number} fileId - L'ID local du fichier
 * @returns {Promise<string>} URL blob pour ouvrir le fichier
 */
export async function serveFile(fileId) {
  if (!fileId) {
    throw new Error("fileId est requis");
  }

  try {
    // Le backend local sert le fichier déchiffré (marche hors ligne)
    const response = await fetch(`${API_CONFIG.baseURL}${ENDPOINTS.files.serve(fileId)}`, {
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => null);
      throw new Error(errorData?.error || `Erreur ${response.status}`);
    }

    // Créer un blob à partir de la réponse
    const blob = await response.blob();
    const blobUrl = window.URL.createObjectURL(toSafeBlob(blob));
    
    return blobUrl;
  } catch (error) {
    console.error(`Erreur lors de l'ouverture du fichier ${fileId}:`, error);
    throw error;
  }
}

/**
 * Télécharge plusieurs fichiers en lot (bulk download)
 * @param {Array<number>} fileIds - Liste des IDs de fichiers à télécharger
 * @returns {Promise<Object>} { downloaded, failed, message }
 */
export async function bulkDownloadFiles(fileIds) {
  if (!fileIds || !Array.isArray(fileIds)) {
    throw new Error("fileIds doit être un tableau");
  }

  try {
    const response = await apiClient.post(ENDPOINTS.files.downloadBulk, { body: { fileIds } });
    return response;
  } catch (error) {
    console.error("Erreur lors du téléchargement en lot:", error);
    throw error;
  }
}

/**
 * Récupère tous les fichiers locaux
 * @returns {Promise<Array>} Liste des fichiers
 */
export async function getAllLocalFiles() {
  try {
    const response = await apiClient.get(ENDPOINTS.files.root);
    return response.files || [];
  } catch (error) {
    console.error("Erreur lors de la récupération des fichiers:", error);
    throw error;
  }
}

// ─── Stockage hors ligne ────────────────────────────────────────────────────

/** Place utilisée par les fichiers téléchargés, par cours : { totalBytes, totalFiles, removableBytes, courses } */
export async function getStorageUsage() {
  return apiClient.get(ENDPOINTS.files.storage);
}

/** Retire la copie hors ligne d'un fichier (il reste disponible sur Moodle) */
export async function removeLocalFile(fileId) {
  return apiClient.delete(ENDPOINTS.files.removeLocal(fileId));
}

/** Retire du hors ligne les fichiers d'un cours ; les fichiers rendus restent. { freedBytes, removed, kept } */
export async function freeCourseSpace(courseId) {
  return apiClient.post(ENDPOINTS.files.freeSpace, { body: { courseId } });
}

/** Le fichier peut-il être retiré du hors ligne ? (même règle que le backend) */
export function isRemovableFile(file) {
  return Boolean(file?.moodleUrl) && !file?.submissionId && (file?.sync_status ?? "SYNCED") === "SYNCED";
}

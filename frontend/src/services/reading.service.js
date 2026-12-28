import apiClient from "@/client/apiClient";
import { ENDPOINTS } from "@/config/endpoints";

/** Fichier (nom, type, cours, téléchargé ?) et position enregistrée */
export async function getReading(fileId) {
  const data = await apiClient.get(ENDPOINTS.reading.file(fileId));
  return data.reading;
}

/** Enregistre la position ({} : marque seulement le fichier comme ouvert) */
export async function saveReading(fileId, { position, total } = {}) {
  const data = await apiClient.put(ENDPOINTS.reading.file(fileId), { body: { position, total } });
  return data.reading;
}

/** Fichiers ouverts récemment, le plus récent d'abord */
export async function getRecentReadings(limit = 6) {
  const data = await apiClient.get(ENDPOINTS.reading.recent, { params: { limit } });
  return data?.recent ?? [];
}

/** Retire un fichier de « Reprendre » */
export async function forgetReading(fileId) {
  await apiClient.delete(ENDPOINTS.reading.file(fileId));
}

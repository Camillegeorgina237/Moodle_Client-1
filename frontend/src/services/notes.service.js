import apiClient from "@/client/apiClient";
import { ENDPOINTS } from "@/config/endpoints";

/** Notes personnelles (toutes, ou celles d'un cours), la plus récente d'abord. */
export async function listNotes(courseId) {
  const response = await apiClient.get(ENDPOINTS.notes.root, courseId ? { params: { courseId } } : undefined);
  return response.notes || [];
}

/** Enregistre la note d'une ressource ; un texte vide la supprime (renvoie null). */
export async function saveModuleNote(moduleId, content) {
  const response = await apiClient.put(ENDPOINTS.notes.module(moduleId), { body: { content } });
  return response.note ?? null;
}

export async function deleteNote(noteId) {
  await apiClient.delete(ENDPOINTS.notes.byId(noteId));
}

export const NOTE_MAX_LENGTH = 20000;

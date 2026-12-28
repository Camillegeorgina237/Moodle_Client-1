import apiClient from "@/client/apiClient";
import { ENDPOINTS } from "@/config/endpoints";

/** Avancement de tous les cours (ou d'un seul) : [{ courseId, total, done, tracked }] */
export async function getCourseProgress(courseId) {
  const data = await apiClient.get(ENDPOINTS.completion.progress, { params: { courseId } });
  return data?.progress ?? [];
}

/** Coche ou décoche une activité ; renvoie { moduleId, tracking, completed, pending } */
export async function setModuleCompletion(moduleId, completed) {
  const data = await apiClient.put(ENDPOINTS.completion.module(moduleId), { body: { completed } });
  return data.completion;
}

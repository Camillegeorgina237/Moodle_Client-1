import { toast } from "sonner";
import { describeError } from "@/utils/errors";

export const UPLOAD_TOAST_OPTS = {
  duration: 4500,
};

export function uploadSuccess(message = "Chargement terminé") {
  toast.success(message, UPLOAD_TOAST_OPTS);
}

export function uploadError(message = "Échec du chargement") {
  toast.error(message, UPLOAD_TOAST_OPTS);
}

export async function runWithUploadFeedback(task, {
  loadingMessage = "Chargement en cours…",
  successMessage = "Chargement terminé",
} = {}) {
  const id = toast.loading(loadingMessage, UPLOAD_TOAST_OPTS);
  try {
    const result = await task();
    toast.success(successMessage, { id, ...UPLOAD_TOAST_OPTS });
    return result;
  } catch (err) {
    const { reason, hint } = describeError(err);
    toast.error(reason, { id, description: hint || undefined, ...UPLOAD_TOAST_OPTS });
    throw err;
  }
}

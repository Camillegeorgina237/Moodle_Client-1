import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { PATHS } from "@/router/paths";
import { serveFile } from "@/services/files.service";
import { saveReading } from "@/services/reading.service";
import { fileKind } from "@/utils/reading";

/**
 * Ouvre un fichier téléchargé : PDF et vidéos dans le lecteur intégré (qui reprend là
 * où l'on s'était arrêté), les autres dans un nouvel onglet du navigateur.
 * forceBrowser : ouvrir dans le navigateur même un PDF ou une vidéo.
 */
export function useOpenFile() {
  const navigate = useNavigate();
  return useCallback(async ({ id, filename, mimeType, forceBrowser = false }) => {
    if (!forceBrowser && fileKind({ filename, mimeType }) !== "other") {
      navigate(PATHS.app.reader(id));
      return;
    }
    const url = await serveFile(id);
    window.open(url, "_blank");
    // Laisse le temps au nouvel onglet de lire le fichier avant de libérer l'adresse
    setTimeout(() => window.URL.revokeObjectURL(url), 60_000);
    saveReading(id, {}).catch(() => {}); // apparaît dans « Reprendre » sur le tableau de bord
  }, [navigate]);
}

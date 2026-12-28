// src/routes/file.routes.ts
import { Router } from "express";
import * as fileController from "../controllers/file.controller.js";

const router = Router();


// ── Bibliothèque globale ──────────────────────────────────────
router.get("/",                      fileController.getAllLocalFiles); // Optionnel : lister toute la bibliothèque
router.get("/storage",               fileController.getStorage);       // Place utilisée, par cours
router.post("/free-space",           fileController.freeSpace);        // { courseId } : retire les fichiers d'un cours

// ── Gestion Unitaire ──────────────────────────────────────────
router.get("/:fileId/serve",         fileController.serveFile);
router.post("/:fileId/download",     fileController.downloadFile);
router.delete("/:fileId/local",      fileController.removeLocal);      // Retire la copie hors ligne

// ── Gestion Multiple (Bulk) ───────────────────────────────────
router.post("/download-bulk",        fileController.bulkDownload);

export default router;
// src/routes/reading.routes.ts
// « Reprendre là où on s'était arrêté » : local au profil, jamais envoyé à Moodle.
import { Router } from "express";
import * as reading from "../controllers/reading.controller.js";

const router = Router();

router.get("/recent",          reading.listRecent);    // ?limit= : fichiers ouverts récemment
router.get("/files/:fileId",   reading.getReading);    // fichier + position enregistrée
router.put("/files/:fileId",   reading.saveReading);   // { position?, total? } ; marque comme ouvert
router.delete("/files/:fileId", reading.forgetReading); // retire de « Reprendre »

export default router;

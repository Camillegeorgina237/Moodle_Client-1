// src/routes/completion.routes.ts
// Progression des cours : cases « Terminé » (envoyées à Moodle si l'achèvement est manuel).
import { Router } from "express";
import * as completion from "../controllers/completion.controller.js";

const router = Router();

router.get("/progress",          completion.getProgress);         // ?courseId= : un seul cours
router.put("/modules/:moduleId", completion.setModuleCompletion); // { completed: boolean }

export default router;

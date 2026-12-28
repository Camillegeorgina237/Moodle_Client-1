// src/routes/note.routes.ts
// Notes personnelles : locales au profil, jamais envoyées à Moodle.
import { Router } from "express";
import * as notes from "../controllers/note.controller.js";

const router = Router();

router.get("/",                   notes.listNotes);      // ?courseId= : notes d'un cours
router.put("/modules/:moduleId",  notes.saveModuleNote); // { content } ; texte vide = suppression
router.delete("/:id",             notes.deleteNote);

export default router;

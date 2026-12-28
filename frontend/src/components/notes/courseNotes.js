import { createContext, useContext } from "react";

/**
 * Notes personnelles du cours affiché, partagées avec chaque élément du cours.
 * { byModule: Map<moduleId, note>, openNote(item) }
 */
export const CourseNotesContext = createContext({ byModule: new Map(), openNote: null });

export const useCourseNotes = () => useContext(CourseNotesContext);

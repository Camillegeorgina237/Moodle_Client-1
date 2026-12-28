import { createContext, useContext } from "react";

/** { enabled, tracked, completions: Map, toggle(moduleId) } — fourni par CourseDetail */
export const CourseCompletionContext = createContext(null);

export const useCourseCompletion = () => useContext(CourseCompletionContext);

export const PATHS = {

  // Zone publique (avec header/footer site)
  public: {
    home:     "/",
    about:    "/about",
    contact:  "/contact",
    services: "/services",
  },

  // Zone auth (sans layout)
  auth: {
    login:    "/login",
    register: "/register",
    forgot:   "/forgot-password",
    // reset:    "/reset-password/:token",
  },

  // Zone application / dashboard
  app: {
    dashboard: "/app",
    profile:   "/app/profile",
    settings:  "/app/settings",
    assignment: "/app/assignment",
    course:"/app/course",
    mediatheque: "/app/mediatheque",
    // Une adresse par cours et par devoir : actualiser et « Précédent » fonctionnent.
    courseDetail:     (id) => `/app/course/${id}`,
    // Cours du catalogue Moodle (« Explorer ») : pas encore dans la base locale, donc
    // pas d'id local ; on les retrouve par leur id Moodle (serverId).
    catalogueCourse:  (serverId) => `/app/course/catalogue/${serverId}`,
    assignmentDetail: (id) => `/app/assignment/${id}`,
  },
};
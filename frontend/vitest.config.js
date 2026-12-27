import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config.js";

// Reprend vite.config.js (alias "@", plugin React). Une adresse d'API fixe évite
// que le .env du développeur change le résultat des tests.
// vite.config.js peut exporter un objet ou une fonction : les deux sont acceptés.
export default defineConfig(async (env) => mergeConfig(
  typeof viteConfig === "function" ? await viteConfig(env) : viteConfig,
  {
    test: {
      environment: "jsdom",
      include: ["tests/**/*.test.{js,jsx}"],
      setupFiles: ["tests/setup.js"],
      env: { VITE_API_URL: "http://api.test/api/v1", TZ: "Europe/Paris" },
      testTimeout: 15_000,
      clearMocks: true,
      restoreMocks: true,
    },
  },
));

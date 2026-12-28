import path from "path";
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Adresses réglées par « node launcher/adresse.mjs » dans frontend/.env.
  // Sans préfixe VITE_ : elles ne sont pas envoyées au navigateur.
  const env = loadEnv(mode, import.meta.dirname, "");
  const client = new URL(env.CLIENT_ADDRESS || "http://localhost:5173");
  const localOnly = ["localhost", "127.0.0.1"].includes(client.hostname);

  const common = {
    port: Number(client.port || 80),
    strictPort: true,
    allowedHosts: [client.hostname],
    // Le navigateur ne parle qu'à cette adresse ; l'API reste fermée au réseau (HOST=false)
    proxy: {
      "/api": { target: env.API_TARGET || "http://127.0.0.1:5000", xfwd: true },
    },
  };

  return {
    plugins: [
      react(),
      tailwindcss(),
    ],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "./src"),
      },
    },
    // pdf.js n'est importé qu'à l'ouverture d'un PDF : le préparer dès le démarrage
    // évite que Vite recharge la page la première fois qu'on ouvre un PDF.
    optimizeDeps: { include: ["pdfjs-dist"] },
    // Le serveur de développement (sources, HMR) reste toujours sur cette machine
    server: { ...common, host: "127.0.0.1" },
    // Seule la version compilée est ouverte au réseau : « npm run reseau ».
    // 0.0.0.0 : http://localhost continue de marcher sur cette machine.
    preview: { ...common, host: localOnly ? "127.0.0.1" : "0.0.0.0" },
  };
});

// src/app.ts
import express from "express";
import { corsOptions } from "./config/cors.js";
import { errorHandler } from "./middlewares/errorHandler.js";
import router, { API_PREFIX } from "./routes/index.js";

const app = express();

// Le frontend relaie /api depuis cette machine : on lit la vraie adresse du navigateur dans
// X-Forwarded-For, sinon tous les ordinateurs du réseau partagent la même limite d'essais.
// "loopback" : l'en-tête est ignoré s'il vient d'une autre machine.
app.set("trust proxy", "loopback");

app.use(corsOptions);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(API_PREFIX, router);

// 404 — route non trouvée
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Handler global d'erreurs — TOUJOURS en dernier
app.use(errorHandler);

export default app;
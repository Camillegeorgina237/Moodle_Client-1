// src/scripts/backup.ts
// Sauvegarde des bases et des médias : npm run db:backup
//
// Peut tourner pendant que le serveur fonctionne. Pour chaque base, on prend le verrou
// d'écriture (BEGIN IMMEDIATE) le temps de copier le fichier et son journal WAL : la copie
// est cohérente, puis le WAL est replié dans la copie. Les copies restent CHIFFRÉES
// (mêmes clés) et sont vérifiées (PRAGMA quick_check) avant d'être déclarées bonnes.
//
// ⚠️ La sauvegarde ne contient PAS les clés : sans ENCRYPTION_KEYS (fichier .env), elle est
// illisible. Garder une copie du .env ailleurs que la sauvegarde (gestionnaire de mots de
// passe, coffre). Restauration : voir docs/BASE_DE_DONNEES.md.

import path from "path";
import { disconnectAll } from "../config/db.js";
import { runBackup } from "../db/backup.js";
import { errorMessage } from "../utils/errors.js";

const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const target = path.join(path.resolve(process.env.BACKUP_DIR ?? "./backups"), stamp);

try {
  console.log(`💾 Backup → ${target}`);
  const { failed } = await runBackup(target);
  console.log(failed ? `⚠️  Done with ${failed} failure(s).` : "✅ Backup complete.");
  console.log("   Reminder: the keys (ENCRYPTION_KEYS in .env) are NOT in the backup. Keep them elsewhere.");
  await disconnectAll();
  process.exit(failed ? 1 : 0);
} catch (err) {
  console.error(`❌ Backup failed: ${errorMessage(err)}`);
  await disconnectAll();
  process.exit(1);
}

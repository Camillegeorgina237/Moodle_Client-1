// src/db/backup.ts
// Sauvegarde des bases et des médias (utilisée par src/scripts/backup.ts : npm run db:backup).
//
// Peut tourner pendant que le serveur fonctionne. Pour chaque base, on prend le verrou
// d'écriture (BEGIN IMMEDIATE) le temps de copier le fichier et son journal WAL : la copie
// est cohérente, puis le WAL est replié dans la copie. Les copies restent CHIFFRÉES
// (mêmes clés) et sont vérifiées (PRAGMA quick_check) avant d'être déclarées bonnes.
//
// ⚠️ La sauvegarde ne contient PAS les clés : sans ENCRYPTION_KEYS (fichier .env), elle est
// illisible. Restauration : voir docs/BASE_DE_DONNEES.md.

import fs from "fs";
import path from "path";
import { env } from "../config/env.js";
import { MASTER_DB_ID, masterDb, masterDbPath, resolveDbPath } from "../config/db.js";
import { BUSY_TIMEOUT_MS, dbKeyFor, openSqlite, profileDbId } from "./sqliteFile.js";
import { resolveUserMediaDir, getMediaRoot } from "../utils/storage.js";
import { errorMessage } from "../utils/errors.js";

/** Copie cohérente d'une base chiffrée, puis vérification de la copie */
const backupDb = async (srcPath: string, destPath: string, key: string): Promise<void> => {
  const source = openSqlite(srcPath, key);
  try {
    await source.execute(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
    const tx = await source.transaction("write"); // BEGIN IMMEDIATE : plus aucun écrivain
    try {
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.copyFileSync(srcPath, destPath);
      if (fs.existsSync(`${srcPath}-wal`)) fs.copyFileSync(`${srcPath}-wal`, `${destPath}-wal`);
    } finally {
      await tx.rollback(); // rien n'a été écrit : on relâche juste le verrou
      tx.close();
    }
  } finally {
    source.close();
  }

  // Replier le WAL dans la copie et la vérifier (même clé : la copie reste chiffrée)
  const copy = openSqlite(destPath, key);
  try {
    await copy.execute("PRAGMA wal_checkpoint(TRUNCATE)");
    await copy.execute("PRAGMA journal_mode=DELETE");
    const check = await copy.execute("PRAGMA quick_check");
    const result = String(check.rows[0]?.[0] ?? "");
    if (result !== "ok") throw new Error(`quick_check failed on the copy: ${result}`);
  } finally {
    copy.close();
  }
  fs.rmSync(`${destPath}-wal`, { force: true });
  fs.rmSync(`${destPath}-shm`, { force: true });
};

export interface BackupResult {
  target: string;
  profiles: number;
  failed: number;
}

/** Sauvegarde master.db, chaque base de profil et ses médias dans `target` */
export const runBackup = async (target: string): Promise<BackupResult> => {
  const dataDir = path.join(target, "data");

  await backupDb(masterDbPath(), path.join(dataDir, "master.db"), dbKeyFor(MASTER_DB_ID) as string);
  console.log("   master.db OK");

  const profiles = await masterDb.profile.findMany({ select: { email: true, dbPath: true } });
  let failed = 0;
  for (const profile of profiles) {
    const name = path.basename(profile.dbPath);
    try {
      await backupDb(
        resolveDbPath(profile.dbPath),
        path.join(dataDir, name),
        dbKeyFor(profileDbId(profile.email)) as string
      );
      const media = resolveUserMediaDir(profile.email);
      if (fs.existsSync(media)) {
        fs.cpSync(media, path.join(dataDir, "media", path.basename(media)), { recursive: true });
      }
      console.log(`   ${name} OK`);
    } catch (err) {
      failed++;
      console.error(`   ${name} FAILED: ${errorMessage(err)}`);
    }
  }

  fs.writeFileSync(
    path.join(target, "LISEZMOI.txt"),
    [
      `Sauvegarde du ${new Date().toLocaleString("fr-FR")} — ${profiles.length} profil(s).`,
      `Bases et médias CHIFFRÉS : il faut les mêmes ENCRYPTION_KEYS (fichier .env) pour les relire.`,
      `Restaurer : arrêter le serveur, remplacer le contenu de DATABASE_DIR (${env.RELATIVE_DATABASE_DIR})`,
      `par le dossier data/ ci-contre (dossier media/ → ${path.relative(process.cwd(), getMediaRoot())}), redémarrer.`,
      "",
    ].join("\n")
  );

  return { target, profiles: profiles.length, failed };
};

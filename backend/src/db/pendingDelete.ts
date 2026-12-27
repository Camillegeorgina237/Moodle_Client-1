// src/db/pendingDelete.ts
// Suppression de fichiers qui peuvent être encore ouverts (base d'un profil supprimé).
//
// Le client libSQL ferme certaines connexions en différé : sous Windows, un fichier
// ouvert ne peut pas être supprimé. Les chemins qui résistent sont notés dans
// <DATABASE_DIR>/.pending-delete.json, réessayés pendant une minute, puis au
// prochain démarrage du serveur.

import fs from "fs";
import path from "path";
import { env } from "../config/env.js";

const RETRY_EVERY_MS = 2000;
const RETRY_COUNT = 30;

const listFile = (): string => path.join(env.DATABASE_DIR, ".pending-delete.json");

const readList = (): string[] => {
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(listFile(), "utf8"));
    return Array.isArray(parsed) ? parsed.filter((p): p is string => typeof p === "string") : [];
  } catch {
    return [];
  }
};

const writeList = (paths: string[]): void => {
  if (paths.length === 0) {
    fs.rmSync(listFile(), { force: true });
  } else {
    fs.writeFileSync(listFile(), JSON.stringify(paths, null, 2));
  }
};

/** Essaie de supprimer chaque chemin ; renvoie ceux qui restent */
const tryRemove = (paths: string[]): string[] =>
  paths.filter((target) => {
    // Sécurité : on ne supprime jamais en dehors de DATABASE_DIR
    const rel = path.relative(env.DATABASE_DIR, path.resolve(target));
    if (rel.startsWith("..") || path.isAbsolute(rel)) {
      console.warn(`[DB] Not deleted (outside DATABASE_DIR): ${target}`);
      return false;
    }
    try {
      fs.rmSync(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
      return false;
    } catch {
      return true;
    }
  });

/**
 * Supprime ces fichiers ou dossiers (sous DATABASE_DIR). Ceux qui sont encore
 * verrouillés sont réessayés en arrière-plan et au prochain démarrage.
 * @returns les chemins pas encore supprimés à la fin de l'appel
 */
export const removeOrSchedule = (paths: string[]): string[] => {
  let remaining = tryRemove(paths);
  if (remaining.length === 0) return [];

  writeList([...new Set([...readList(), ...remaining])]);
  let attempts = 0;
  const timer = setInterval(() => {
    remaining = tryRemove(remaining);
    if (remaining.length === 0 || ++attempts >= RETRY_COUNT) {
      clearInterval(timer);
      writeList(readList().filter((p) => fs.existsSync(p)));
    }
  }, RETRY_EVERY_MS);
  timer.unref(); // n'empêche pas l'arrêt du serveur
  return remaining;
};

/** Au démarrage : termine les suppressions restées en attente */
export const purgePendingDeletes = (): number => {
  const pending = readList();
  if (pending.length === 0) return 0;
  const remaining = tryRemove(pending);
  writeList(remaining);
  return pending.length - remaining.length;
};

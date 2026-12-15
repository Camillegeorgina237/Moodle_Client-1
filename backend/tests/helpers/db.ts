// Profils de test sur de VRAIES bases chiffrées, préparées comme au démarrage du
// serveur (migrateMasterDb / migrateUserDb : chiffrement puis migrations).
import fs from "node:fs";
import path from "node:path";
import { env } from "../../src/config/env.js";
import { masterDb, getDb, buildDbRelPath, type UserDb } from "../../src/config/db.js";
import { migrateMasterDb, migrateUserDb } from "../../src/scripts/migrate-user.js";
import { signJwt } from "../../src/utils/jwt.js";
import { hashPassword } from "../../src/utils/password.js";
import { encryptSecret } from "../../src/utils/secretBox.js";
import type { Role } from "../../src/types/auth.js";

/** Sécurité : on ne touche JAMAIS à un fichier hors du dossier temporaire de test. */
export const assertTestDir = (target: string): void => {
  const inTestDir = path.resolve(target).startsWith(path.resolve(env.DATABASE_DIR));
  if (!env.isTest || !inTestDir || !path.basename(env.DATABASE_DIR).startsWith("moodle-client-test-")) {
    throw new Error(`Refusing to touch a file outside the test directory: ${target}`);
  }
};

/** Chemin d'un fichier dans le dossier temporaire de test */
export const testPath = (...parts: string[]): string => {
  const target = path.join(env.DATABASE_DIR, ...parts);
  assertTestDir(target);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  return target;
};

let masterReady = false;
export const initTestDb = async (): Promise<void> => {
  if (masterReady) return;
  assertTestDir(path.join(env.DATABASE_DIR, "master.db"));
  await migrateMasterDb();
  masterReady = true;
};

export interface TestProfile {
  id: number;
  email: string;
  username: string;
  password: string;
  role: Role;
  dbPath: string;
  tokenVersion: number;
  token: string;
}

let counter = 0;

export const createTestProfile = async (
  opts: { role?: Role; password?: string; email?: string } = {},
): Promise<TestProfile> => {
  await initTestDb();
  const n = ++counter;
  const email = opts.email ?? `user${n}@example.com`;
  const username = `user${n}`;
  const password = opts.password ?? "Password-123";
  const role: Role = opts.role ?? "STUDENT";
  const dbPath = buildDbRelPath(email);

  assertTestDir(path.resolve(dbPath));
  await migrateUserDb(dbPath, email);
  await masterDb.profile.create({ data: { email, username, name: `User ${n}`, role, dbPath } });

  const localUser = await getDb(email, dbPath).localUser.create({
    data: {
      email,
      username,
      name: `User ${n}`,
      role,
      clientPasswordHash: await hashPassword(password, email),
      moodleToken: encryptSecret("test-moodle-token"),
      moodleUserId: 1000 + n,
      server_id: 1000 + n,
      sync_status: "SYNCED",
    },
  });

  const token = signJwt({ id: localUser.id, email, username, role }, localUser.tokenVersion);
  return { id: localUser.id, email, username, password, role, dbPath, tokenVersion: localUser.tokenVersion, token };
};

export const authHeader = (p: Pick<TestProfile, "token">): { Authorization: string } => ({
  Authorization: `Bearer ${p.token}`,
});

/** JWT valide pour ce profil, avec des valeurs imposées (pour tester un JWT « menteur »). */
export const signTokenFor = (
  p: TestProfile,
  overrides: Partial<{ role: Role; tokenVersion: number }> = {},
): string =>
  signJwt(
    { id: p.id, email: p.email, username: p.username, role: overrides.role ?? p.role },
    overrides.tokenVersion ?? p.tokenVersion,
  );

/** Client Prisma de la base d'un profil de test (pour modifier ou lire des données). */
export const dbOf = (p: TestProfile): UserDb => getDb(p.email, p.dbPath);

/** true si le fichier commence par l'en-tête d'une base SQLite EN CLAIR */
export const isPlainSqlite = (file: string): boolean => {
  const header = Buffer.alloc(16);
  const fd = fs.openSync(file, "r");
  try {
    fs.readSync(fd, header, 0, 16, 0);
  } finally {
    fs.closeSync(fd);
  }
  return header.toString("latin1").startsWith("SQLite format 3");
};

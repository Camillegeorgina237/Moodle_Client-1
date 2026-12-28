// src/utils/input.ts
// Contrôle des valeurs reçues du client (adresse, corps JSON) avant de les utiliser.
import { HttpError } from "./errors.js";

const MAX_ID = 2 ** 31 - 1; // Int de Prisma

/** Identifiant numérique reçu dans l'adresse ou le corps ; 400 s'il est invalide */
export const parseId = (value: unknown): number => {
  const text = typeof value === "number" ? String(value) : value;
  const id = typeof text === "string" && /^\d+$/.test(text) ? Number(text) : 0;
  if (id < 1 || id > MAX_ID) throw new HttpError(400, "Identifiant invalide.");
  return id;
};

/** true si la valeur est absente ou du texte (un objet serait compris par Prisma comme un filtre) */
export const isOptionalText = (value: unknown): value is string | null | undefined =>
  value === undefined || value === null || typeof value === "string";

/** Adresse http(s) complète : refuse javascript:, data:, file:... */
export const isHttpUrl = (value: unknown): value is string => {
  if (typeof value !== "string") return false;
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

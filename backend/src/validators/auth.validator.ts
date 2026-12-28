// src/validators/auth.validator.ts
// Validation vanilla — pas de dépendance externe (Zod, Joi...)
// Chaque fonction retourne { errors: string[] }
// Les entrées viennent de req.body : typées unknown et vérifiées ici.

import { isOptionalText } from "../utils/input.js";

export interface ValidationResult {
  errors: string[];
}

const isBlank = (value: unknown): boolean =>
  typeof value !== "string" || !value.trim();

const isMissing = (value: unknown): boolean => !value;

// Longueur du mot de passe local. Le minimum reste 8 pour suivre le frontend
// (CreateProfileDialog, Profile) ; à monter à 12 avec le groupe frontend.
// Le maximum évite de faire hacher des textes énormes.
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 256;

export const validateCreateProfile = ({
  email,
  username,
  serverPassword,
  clientPassword,
}: {
  email?: unknown;
  username?: unknown;
  serverPassword?: unknown;
  clientPassword?: unknown;
}): ValidationResult => {
  const errors: string[] = [];

  if (isBlank(email)) {
    errors.push("email is required");
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((email as string).trim())) {
    errors.push("email must be a valid email address");
  }

  if (isBlank(username)) errors.push("username is required");
  if (isMissing(serverPassword)) errors.push("serverPassword is required");

  if (isMissing(clientPassword)) {
    errors.push("clientPassword is required");
  } else if (typeof clientPassword !== "string" || clientPassword.length < PASSWORD_MIN) {
    errors.push(`clientPassword must be at least ${PASSWORD_MIN} characters`);
  } else if (clientPassword.length > PASSWORD_MAX) {
    errors.push(`clientPassword must be at most ${PASSWORD_MAX} characters`);
  }

  return { errors };
};

export const validateLogin = ({
  username,
  email,
  clientPassword,
}: {
  username?: unknown;
  email?: unknown;
  clientPassword?: unknown;
}): ValidationResult => {
  const errors: string[] = [];
  if (!isOptionalText(username) || !isOptionalText(email)) {
    // Un objet deviendrait un filtre Prisma et échapperait à la limite d'essais du profil
    errors.push("username and email must be text");
  } else if (isBlank(username) && isBlank(email)) {
    errors.push("username (or email) is required");
  }
  if (isMissing(clientPassword)) {
    errors.push("clientPassword is required");
  } else if (typeof clientPassword !== "string") {
    errors.push("clientPassword must be text");
  }
  return { errors };
};

export const validateUpdateMe = ({ name }: { name?: unknown }): ValidationResult => {
  const errors: string[] = [];
  if (name !== undefined && isBlank(name)) errors.push("name cannot be empty");
  return { errors };
};

export const validateRefreshToken = ({
  serverPassword,
}: {
  serverPassword?: unknown;
}): ValidationResult => {
  const errors: string[] = [];
  if (isMissing(serverPassword)) errors.push("serverPassword is required");
  return { errors };
};

/** DELETE /auth/me : le mot de passe local confirme la suppression */
export const validateDeleteMe = ({ clientPassword }: { clientPassword?: unknown }): ValidationResult => {
  const errors: string[] = [];
  if (isMissing(clientPassword) || typeof clientPassword !== "string") {
    errors.push("clientPassword is required to delete the profile");
  }
  return { errors };
};

export const validateChangePassword = ({
  currentPassword,
  newPassword,
}: {
  currentPassword?: unknown;
  newPassword?: unknown;
}): ValidationResult => {
  const errors: string[] = [];
  if (isMissing(currentPassword)) errors.push("currentPassword is required");
  if (isMissing(newPassword)) {
    errors.push("newPassword is required");
  } else if (typeof newPassword !== "string" || newPassword.length < PASSWORD_MIN) {
    errors.push(`newPassword must be at least ${PASSWORD_MIN} characters`);
  } else if (newPassword.length > PASSWORD_MAX) {
    errors.push(`newPassword must be at most ${PASSWORD_MAX} characters`);
  }
  return { errors };
};

// ─── Photo de profil ─────────────────────────────────────────
// Data URL d'une image déjà réduite par le frontend (256 px). Limite sous celle du
// corps JSON d'Express (100 Ko) : 64 Ko d'image, soit ~86 Ko en base64.
export const AVATAR_MAX_BYTES = 64 * 1024;
const AVATAR_RE = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

/** Les premiers octets doivent correspondre au type annoncé (pas un fichier renommé) */
const matchesSignature = (type: string, bytes: Buffer): boolean => {
  if (type === "jpeg") return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "png") return bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP";
};

export const validateAvatar = ({ image }: { image?: unknown }): ValidationResult => {
  if (typeof image !== "string" || !image) return { errors: ["image is required"] };
  const match = AVATAR_RE.exec(image);
  if (!match) return { errors: ["image must be a JPEG, PNG or WebP data URL"] };
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length > AVATAR_MAX_BYTES) return { errors: [`image must be at most ${AVATAR_MAX_BYTES / 1024} KB`] };
  if (!matchesSignature(match[1], bytes)) return { errors: ["image content does not match its type"] };
  return { errors: [] };
};

// ─── Mot de passe local oublié ───────────────────────────────
// L'identité est prouvée par les identifiants Moodle, puis un nouveau mot de passe local est posé.
export const validateResetPassword = ({
  username,
  serverPassword,
  newPassword,
}: {
  username?: unknown;
  serverPassword?: unknown;
  newPassword?: unknown;
}): ValidationResult => {
  const errors: string[] = [];
  if (isBlank(username)) errors.push("username is required");
  if (isMissing(serverPassword) || typeof serverPassword !== "string") errors.push("serverPassword is required");
  if (isMissing(newPassword)) {
    errors.push("newPassword is required");
  } else if (typeof newPassword !== "string" || newPassword.length < PASSWORD_MIN) {
    errors.push(`newPassword must be at least ${PASSWORD_MIN} characters`);
  } else if (newPassword.length > PASSWORD_MAX) {
    errors.push(`newPassword must be at most ${PASSWORD_MAX} characters`);
  }
  return { errors };
};

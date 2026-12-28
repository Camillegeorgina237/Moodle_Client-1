// src/utils/moodleUrl.ts
// Les fichiers sont enregistrés avec leur URL Moodle complète. Quand l'adresse de Moodle
// change (autre machine, autre IP), seul le début de l'URL change : ces fonctions le remplacent.
import type { UserDb } from "../config/db.js";

const FILE_PATH = /^https?:\/\/[^?#]*?(\/(?:webservice\/)?pluginfile\.php\/.*)$/i;

/** Remplace l'adresse du site dans une URL pluginfile.php ; les autres URL sont inchangées */
export const rebaseMoodleFileUrl = (fileUrl: string, siteUrl: string): string => {
  const filePath = FILE_PATH.exec(fileUrl)?.[1];
  return filePath ? siteUrl.replace(/\/+$/, "") + filePath : fileUrl;
};

/** true si l'adresse est bien sur ce site Moodle (seul endroit où envoyer le token) */
export const isOnMoodleSite = (fileUrl: URL, siteUrl: string): boolean =>
  fileUrl.href.startsWith(new URL(`${siteUrl.replace(/\/+$/, "")}/`).href);

/** Aligne les URL enregistrées sur l'adresse que Moodle utilise aujourd'hui (siteInfo.siteurl) */
export const rebaseStoredFileUrls = async (prisma: UserDb, siteUrl: string): Promise<number> => {
  const files = await prisma.localFile.findMany({
    where: { moodleUrl: { not: null } },
    select: { id: true, moodleUrl: true },
  });
  const known = new Set(files.map((f) => f.moodleUrl));
  const changes = files.flatMap(({ id, moodleUrl }) => {
    const next = rebaseMoodleFileUrl(moodleUrl as string, siteUrl);
    // moodleUrl est unique : si la nouvelle URL existe déjà, on laisse l'ancienne ligne
    if (next === moodleUrl || known.has(next)) return [];
    known.add(next);
    return [prisma.localFile.update({ where: { id }, data: { moodleUrl: next } })];
  });
  if (changes.length) await prisma.$transaction(changes);
  return changes.length;
};

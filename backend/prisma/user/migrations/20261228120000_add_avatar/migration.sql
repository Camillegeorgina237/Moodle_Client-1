-- Photo de profil locale : data URL d'une image réduite (64 Ko max), stockée dans la
-- base chiffrée du profil. NULL = pas de photo (le frontend affiche les initiales).
-- AlterTable
ALTER TABLE "LocalUser" ADD COLUMN "avatar" TEXT;

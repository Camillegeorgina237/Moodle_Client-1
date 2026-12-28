-- Dernier nom complet vu sur Moodle (la synchro n'écrase plus un nom modifié localement)
ALTER TABLE "LocalUser" ADD COLUMN "serverName" TEXT;
UPDATE "LocalUser" SET "serverName" = "name" WHERE "sync_status" = 'SYNCED';

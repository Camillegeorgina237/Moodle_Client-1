-- Rôle du participant dans le cours (TEACHER | STUDENT), pour séparer enseignants et étudiants
ALTER TABLE "CourseParticipant" ADD COLUMN "role" TEXT;

-- Un étudiant ne garde pas l'adresse email des autres inscrits
-- (elles étaient enregistrées par la synchro jusqu'ici).
UPDATE "CourseParticipant" SET "email" = NULL
WHERE (SELECT "role" FROM "LocalUser" LIMIT 1) = 'STUDENT';

-- D8 : Profile.role devient l'enum ProfileRole (STUDENT | TEACHER | ADMIN).
-- SQLite stocke toujours du texte : on normalise les anciennes valeurs pour que le
-- client Prisma puisse les lire.
UPDATE "Profile" SET "role" = UPPER(TRIM("role"));
UPDATE "Profile" SET "role" = 'STUDENT' WHERE "role" NOT IN ('STUDENT', 'TEACHER', 'ADMIN');

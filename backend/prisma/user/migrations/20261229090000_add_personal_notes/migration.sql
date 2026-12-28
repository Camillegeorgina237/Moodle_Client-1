-- Notes personnelles : une par ressource de cours (module), gardées dans la base chiffrée
-- du profil et jamais envoyées à Moodle. Si la ressource disparaît, la note reste
-- (moduleId à NULL) avec le nom de la ressource et du cours recopiés.
-- CreateTable
CREATE TABLE "PersonalNote" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "moduleId" INTEGER,
    "content" TEXT NOT NULL,
    "moduleName" TEXT NOT NULL,
    "courseTitle" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PersonalNote_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "Module" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "PersonalNote_moduleId_key" ON "PersonalNote"("moduleId");

-- CreateIndex
CREATE INDEX "PersonalNote_updatedAt_idx" ON "PersonalNote"("updatedAt");

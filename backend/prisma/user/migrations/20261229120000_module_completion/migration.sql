-- Achèvement des activités (case « Terminé ») : lu sur Moodle, coché hors ligne,
-- envoyé à la synchro quand l'achèvement est manuel.
-- CreateTable
CREATE TABLE "ModuleCompletion" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "moduleId" INTEGER NOT NULL,
    "tracking" INTEGER NOT NULL DEFAULT 0,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "completedAt" INTEGER,
    "sync_status" TEXT NOT NULL DEFAULT 'SYNCED',
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ModuleCompletion_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "Module" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "ModuleCompletion_moduleId_key" ON "ModuleCompletion"("moduleId");

-- CreateIndex
CREATE INDEX "ModuleCompletion_sync_status_idx" ON "ModuleCompletion"("sync_status");

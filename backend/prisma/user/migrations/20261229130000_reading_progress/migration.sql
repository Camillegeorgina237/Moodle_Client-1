-- « Reprendre là où on s'était arrêté » : page (PDF) ou seconde (vidéo) atteinte par fichier.
-- CreateTable
CREATE TABLE "ReadingProgress" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "fileId" INTEGER NOT NULL,
    "position" REAL NOT NULL DEFAULT 0,
    "total" REAL,
    "lastOpenedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReadingProgress_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "LocalFile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "ReadingProgress_fileId_key" ON "ReadingProgress"("fileId");

-- CreateIndex
CREATE INDEX "ReadingProgress_lastOpenedAt_idx" ON "ReadingProgress"("lastOpenedAt");

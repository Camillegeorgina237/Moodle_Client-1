-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Assignment" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "courseId" INTEGER NOT NULL,
    "moduleId" INTEGER,
    "name" TEXT NOT NULL,
    "intro" TEXT,
    "activity" TEXT,
    "allowSubmissionsFromDate" INTEGER,
    "dueDate" INTEGER,
    "cutoffDate" INTEGER,
    "requiresText" BOOLEAN NOT NULL DEFAULT false,
    "wordLimit" INTEGER,
    "requiresFile" BOOLEAN NOT NULL DEFAULT false,
    "maxFiles" INTEGER,
    "maxFileSize" INTEGER,
    "maxAttempts" INTEGER,
    "maxGrade" REAL,
    "server_id" INTEGER,
    "sync_status" TEXT NOT NULL DEFAULT 'SYNCED',
    "server_timemodified" INTEGER,
    "local_updated_at" DATETIME NOT NULL,
    "last_synced_at" INTEGER,
    CONSTRAINT "Assignment_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Assignment_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "Module" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Assignment" ("activity", "allowSubmissionsFromDate", "courseId", "cutoffDate", "dueDate", "id", "intro", "last_synced_at", "local_updated_at", "maxAttempts", "maxFileSize", "maxFiles", "maxGrade", "moduleId", "name", "requiresFile", "requiresText", "server_id", "server_timemodified", "sync_status", "wordLimit") SELECT "activity", "allowSubmissionsFromDate", "courseId", "cutoffDate", "dueDate", "id", "intro", "last_synced_at", "local_updated_at", "maxAttempts", "maxFileSize", "maxFiles", "maxGrade", "moduleId", "name", "requiresFile", "requiresText", "server_id", "server_timemodified", "sync_status", "wordLimit" FROM "Assignment";
DROP TABLE "Assignment";
ALTER TABLE "new_Assignment" RENAME TO "Assignment";
CREATE UNIQUE INDEX "Assignment_server_id_key" ON "Assignment"("server_id");
CREATE INDEX "Assignment_courseId_idx" ON "Assignment"("courseId");
CREATE INDEX "Assignment_moduleId_idx" ON "Assignment"("moduleId");
CREATE TABLE "new_AssignmentSubmission" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "assignmentId" INTEGER NOT NULL,
    "moodleUserId" INTEGER,
    "attemptNumber" INTEGER NOT NULL DEFAULT 0,
    "submissionText" TEXT,
    "state" TEXT NOT NULL DEFAULT 'DRAFT',
    "grade" REAL,
    "gradedAt" INTEGER,
    "feedback" TEXT,
    "server_id" INTEGER,
    "sync_status" TEXT NOT NULL DEFAULT 'PENDING_PUSH',
    "server_timemodified" INTEGER,
    "local_updated_at" DATETIME NOT NULL,
    "last_synced_at" INTEGER,
    CONSTRAINT "AssignmentSubmission_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "Assignment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_AssignmentSubmission" ("assignmentId", "attemptNumber", "feedback", "grade", "gradedAt", "id", "last_synced_at", "local_updated_at", "moodleUserId", "server_id", "server_timemodified", "state", "submissionText", "sync_status") SELECT "assignmentId", "attemptNumber", "feedback", "grade", "gradedAt", "id", "last_synced_at", "local_updated_at", "moodleUserId", "server_id", "server_timemodified", "state", "submissionText", "sync_status" FROM "AssignmentSubmission";
DROP TABLE "AssignmentSubmission";
ALTER TABLE "new_AssignmentSubmission" RENAME TO "AssignmentSubmission";
CREATE UNIQUE INDEX "AssignmentSubmission_server_id_key" ON "AssignmentSubmission"("server_id");
CREATE INDEX "AssignmentSubmission_assignmentId_moodleUserId_idx" ON "AssignmentSubmission"("assignmentId", "moodleUserId");
CREATE INDEX "AssignmentSubmission_sync_status_idx" ON "AssignmentSubmission"("sync_status");
CREATE TABLE "new_CalendarEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "eventType" TEXT NOT NULL,
    "timeStart" INTEGER NOT NULL,
    "timeDuration" INTEGER NOT NULL DEFAULT 0,
    "courseId" INTEGER,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "server_id" INTEGER,
    "sync_status" TEXT NOT NULL DEFAULT 'SYNCED',
    "server_timemodified" INTEGER,
    "local_updated_at" DATETIME NOT NULL,
    "last_synced_at" INTEGER,
    CONSTRAINT "CalendarEvent_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_CalendarEvent" ("courseId", "description", "eventType", "id", "isDeleted", "last_synced_at", "local_updated_at", "name", "server_id", "server_timemodified", "sync_status", "timeDuration", "timeStart") SELECT "courseId", "description", "eventType", "id", "isDeleted", "last_synced_at", "local_updated_at", "name", "server_id", "server_timemodified", "sync_status", "timeDuration", "timeStart" FROM "CalendarEvent";
DROP TABLE "CalendarEvent";
ALTER TABLE "new_CalendarEvent" RENAME TO "CalendarEvent";
CREATE UNIQUE INDEX "CalendarEvent_server_id_key" ON "CalendarEvent"("server_id");
CREATE INDEX "CalendarEvent_courseId_idx" ON "CalendarEvent"("courseId");
CREATE INDEX "CalendarEvent_sync_status_idx" ON "CalendarEvent"("sync_status");
CREATE TABLE "new_CourseParticipant" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "courseId" INTEGER NOT NULL,
    "moodleUserId" INTEGER NOT NULL,
    "fullname" TEXT NOT NULL,
    "email" TEXT,
    "profileImageUrl" TEXT,
    CONSTRAINT "CourseParticipant_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_CourseParticipant" ("courseId", "email", "fullname", "id", "moodleUserId", "profileImageUrl") SELECT "courseId", "email", "fullname", "id", "moodleUserId", "profileImageUrl" FROM "CourseParticipant";
DROP TABLE "CourseParticipant";
ALTER TABLE "new_CourseParticipant" RENAME TO "CourseParticipant";
CREATE UNIQUE INDEX "CourseParticipant_courseId_moodleUserId_key" ON "CourseParticipant"("courseId", "moodleUserId");
-- D5 : server_id et moodleUserId deviennent obligatoires. Les lignes sans élève ou
-- sans item (anciennes notes d'avant 20261209120000_grade_per_student) sont supprimées :
-- ce sont des copies de Moodle, la prochaine synchro les recrée correctement.
DELETE FROM "Grade" WHERE "server_id" IS NULL OR "moodleUserId" IS NULL;
CREATE TABLE "new_Grade" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "courseId" INTEGER NOT NULL,
    "itemName" TEXT NOT NULL,
    "itemType" TEXT NOT NULL,
    "itemInstance" INTEGER,
    "grade" REAL,
    "maxGrade" REAL,
    "percentage" REAL,
    "moodleUserId" INTEGER NOT NULL,
    "server_id" INTEGER NOT NULL,
    "sync_status" TEXT NOT NULL DEFAULT 'SYNCED',
    "server_timemodified" INTEGER,
    "local_updated_at" DATETIME NOT NULL,
    "last_synced_at" INTEGER,
    CONSTRAINT "Grade_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Grade" ("courseId", "grade", "id", "itemInstance", "itemName", "itemType", "last_synced_at", "local_updated_at", "maxGrade", "moodleUserId", "percentage", "server_id", "server_timemodified", "sync_status") SELECT "courseId", "grade", "id", "itemInstance", "itemName", "itemType", "last_synced_at", "local_updated_at", "maxGrade", "moodleUserId", "percentage", "server_id", "server_timemodified", "sync_status" FROM "Grade";
DROP TABLE "Grade";
ALTER TABLE "new_Grade" RENAME TO "Grade";
CREATE INDEX "Grade_courseId_idx" ON "Grade"("courseId");
CREATE UNIQUE INDEX "Grade_server_id_moodleUserId_key" ON "Grade"("server_id", "moodleUserId");
CREATE TABLE "new_LocalFile" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "filename" TEXT NOT NULL,
    "moodleUrl" TEXT,
    "mimeType" TEXT,
    "fileSize" INTEGER,
    "localPath" TEXT,
    "fileResourceId" INTEGER,
    "folderResourceId" INTEGER,
    "assignmentId" INTEGER,
    "submissionId" INTEGER,
    "server_id" INTEGER,
    "sync_status" TEXT NOT NULL DEFAULT 'SYNCED',
    "server_timemodified" INTEGER,
    "local_updated_at" DATETIME NOT NULL,
    "last_synced_at" INTEGER,
    CONSTRAINT "LocalFile_fileResourceId_fkey" FOREIGN KEY ("fileResourceId") REFERENCES "FileResource" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LocalFile_folderResourceId_fkey" FOREIGN KEY ("folderResourceId") REFERENCES "FolderResource" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LocalFile_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "Assignment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LocalFile_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "AssignmentSubmission" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_LocalFile" ("assignmentId", "fileResourceId", "fileSize", "filename", "folderResourceId", "id", "last_synced_at", "localPath", "local_updated_at", "mimeType", "moodleUrl", "server_id", "server_timemodified", "submissionId", "sync_status") SELECT "assignmentId", "fileResourceId", "fileSize", "filename", "folderResourceId", "id", "last_synced_at", "localPath", "local_updated_at", "mimeType", "moodleUrl", "server_id", "server_timemodified", "submissionId", "sync_status" FROM "LocalFile";
DROP TABLE "LocalFile";
ALTER TABLE "new_LocalFile" RENAME TO "LocalFile";
CREATE UNIQUE INDEX "LocalFile_moodleUrl_key" ON "LocalFile"("moodleUrl");
CREATE UNIQUE INDEX "LocalFile_server_id_key" ON "LocalFile"("server_id");
CREATE INDEX "LocalFile_fileResourceId_idx" ON "LocalFile"("fileResourceId");
CREATE INDEX "LocalFile_folderResourceId_idx" ON "LocalFile"("folderResourceId");
CREATE INDEX "LocalFile_assignmentId_idx" ON "LocalFile"("assignmentId");
CREATE INDEX "LocalFile_submissionId_idx" ON "LocalFile"("submissionId");
CREATE INDEX "LocalFile_sync_status_idx" ON "LocalFile"("sync_status");
CREATE TABLE "new_Module" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "courseId" INTEGER NOT NULL,
    "sectionId" INTEGER,
    "name" TEXT NOT NULL,
    "modType" TEXT NOT NULL,
    "instance" INTEGER,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "description" TEXT,
    "server_id" INTEGER,
    "sync_status" TEXT NOT NULL DEFAULT 'SYNCED',
    "server_timemodified" INTEGER,
    "local_updated_at" DATETIME NOT NULL,
    "last_synced_at" INTEGER,
    CONSTRAINT "Module_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Module_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Module" ("courseId", "description", "id", "instance", "last_synced_at", "local_updated_at", "modType", "name", "sectionId", "server_id", "server_timemodified", "sortOrder", "sync_status", "visible") SELECT "courseId", "description", "id", "instance", "last_synced_at", "local_updated_at", "modType", "name", "sectionId", "server_id", "server_timemodified", "sortOrder", "sync_status", "visible" FROM "Module";
DROP TABLE "Module";
ALTER TABLE "new_Module" RENAME TO "Module";
CREATE UNIQUE INDEX "Module_server_id_key" ON "Module"("server_id");
CREATE INDEX "Module_courseId_idx" ON "Module"("courseId");
CREATE INDEX "Module_sectionId_idx" ON "Module"("sectionId");
CREATE INDEX "Module_sync_status_idx" ON "Module"("sync_status");
CREATE TABLE "new_Section" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "courseId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "sectionIndex" INTEGER NOT NULL,
    "summary" TEXT,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "server_id" INTEGER,
    "sync_status" TEXT NOT NULL DEFAULT 'SYNCED',
    "server_timemodified" INTEGER,
    "local_updated_at" DATETIME NOT NULL,
    "last_synced_at" INTEGER,
    CONSTRAINT "Section_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Section" ("courseId", "id", "last_synced_at", "local_updated_at", "name", "sectionIndex", "server_id", "server_timemodified", "summary", "sync_status", "visible") SELECT "courseId", "id", "last_synced_at", "local_updated_at", "name", "sectionIndex", "server_id", "server_timemodified", "summary", "sync_status", "visible" FROM "Section";
DROP TABLE "Section";
ALTER TABLE "new_Section" RENAME TO "Section";
CREATE UNIQUE INDEX "Section_server_id_key" ON "Section"("server_id");
CREATE INDEX "Section_courseId_idx" ON "Section"("courseId");
CREATE TABLE "new_SyncCursor" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "lastCursor" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SyncCursor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "LocalUser" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_SyncCursor" ("id", "lastCursor", "updatedAt", "userId") SELECT "id", "lastCursor", "updatedAt", "userId" FROM "SyncCursor";
DROP TABLE "SyncCursor";
ALTER TABLE "new_SyncCursor" RENAME TO "SyncCursor";
CREATE UNIQUE INDEX "SyncCursor_userId_key" ON "SyncCursor"("userId");
CREATE TABLE "new_SyncLog" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "status" TEXT NOT NULL,
    "pushed" INTEGER NOT NULL DEFAULT 0,
    "pulled" INTEGER NOT NULL DEFAULT 0,
    "conflicts" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    CONSTRAINT "SyncLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "LocalUser" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_SyncLog" ("conflicts", "errorMessage", "finishedAt", "id", "pulled", "pushed", "startedAt", "status", "userId") SELECT "conflicts", "errorMessage", "finishedAt", "id", "pulled", "pushed", "startedAt", "status", "userId" FROM "SyncLog";
DROP TABLE "SyncLog";
ALTER TABLE "new_SyncLog" RENAME TO "SyncLog";
CREATE INDEX "SyncLog_userId_idx" ON "SyncLog"("userId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "Course_sync_status_idx" ON "Course"("sync_status");

-- CreateIndex
CREATE INDEX "ExternalUrl_moduleId_idx" ON "ExternalUrl"("moduleId");

-- CreateIndex
CREATE INDEX "FileResource_moduleId_idx" ON "FileResource"("moduleId");

-- CreateIndex
CREATE INDEX "FolderResource_moduleId_idx" ON "FolderResource"("moduleId");

-- CreateIndex
CREATE INDEX "LocalUser_sync_status_idx" ON "LocalUser"("sync_status");

-- D9 : une seule ligne LocalUser par base (un profil = une base).
-- Prisma ne gère pas les triggers : à recopier si une migration recrée LocalUser.
CREATE TRIGGER "LocalUser_single_row"
BEFORE INSERT ON "LocalUser"
WHEN (SELECT COUNT(*) FROM "LocalUser") >= 1
BEGIN
    SELECT RAISE(ABORT, 'LocalUser: only one local user per profile database');
END;

-- CreateTable
CREATE TABLE "HermesSyncRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "syncType" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "requestSummaryJson" TEXT NOT NULL,
    "responseSummaryJson" TEXT,
    "errorMessage" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "syncedAt" DATETIME,
    CONSTRAINT "HermesSyncRecord_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "EditorialTask" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "HermesSyncRecord_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "ArticleVersion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_ArticleVersion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "workflowRunId" TEXT,
    "versionNumber" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "lead" TEXT NOT NULL,
    "outlineJson" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "conclusion" TEXT NOT NULL,
    "writingNotesJson" TEXT NOT NULL,
    "factualWarningsJson" TEXT NOT NULL,
    "generatedBy" TEXT NOT NULL,
    "generationModel" TEXT,
    "isCurrent" BOOLEAN NOT NULL DEFAULT true,
    "parentVersionId" TEXT,
    "createdFrom" TEXT NOT NULL DEFAULT 'initial_workflow',
    "revisionThreadId" TEXT,
    "revisionInstruction" TEXT,
    "changeSummaryJson" TEXT NOT NULL DEFAULT '[]',
    "modifiedSectionsJson" TEXT NOT NULL DEFAULT '[]',
    "verificationStatus" TEXT NOT NULL DEFAULT 'not_checked',
    "riskLevel" TEXT NOT NULL DEFAULT 'unknown',
    "hermesContextUsed" BOOLEAN NOT NULL DEFAULT false,
    "hermesStyleContextJson" TEXT,
    "hermesContextRetrievedAt" DATETIME,
    "hermesSyncStatus" TEXT NOT NULL DEFAULT 'not_synced',
    "isFinalApprovedVersion" BOOLEAN NOT NULL DEFAULT false,
    "approvedAt" DATETIME,
    "adoptionReason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ArticleVersion_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "EditorialTask" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ArticleVersion_workflowRunId_fkey" FOREIGN KEY ("workflowRunId") REFERENCES "WorkflowRun" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ArticleVersion_parentVersionId_fkey" FOREIGN KEY ("parentVersionId") REFERENCES "ArticleVersion" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ArticleVersion_revisionThreadId_fkey" FOREIGN KEY ("revisionThreadId") REFERENCES "RevisionThread" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_ArticleVersion" ("body", "changeSummaryJson", "conclusion", "createdAt", "createdFrom", "factualWarningsJson", "generatedBy", "generationModel", "id", "isCurrent", "lead", "modifiedSectionsJson", "outlineJson", "parentVersionId", "revisionInstruction", "revisionThreadId", "riskLevel", "taskId", "title", "verificationStatus", "versionNumber", "workflowRunId", "writingNotesJson") SELECT "body", "changeSummaryJson", "conclusion", "createdAt", "createdFrom", "factualWarningsJson", "generatedBy", "generationModel", "id", "isCurrent", "lead", "modifiedSectionsJson", "outlineJson", "parentVersionId", "revisionInstruction", "revisionThreadId", "riskLevel", "taskId", "title", "verificationStatus", "versionNumber", "workflowRunId", "writingNotesJson" FROM "ArticleVersion";
DROP TABLE "ArticleVersion";
ALTER TABLE "new_ArticleVersion" RENAME TO "ArticleVersion";
CREATE INDEX "ArticleVersion_workflowRunId_idx" ON "ArticleVersion"("workflowRunId");
CREATE INDEX "ArticleVersion_parentVersionId_idx" ON "ArticleVersion"("parentVersionId");
CREATE INDEX "ArticleVersion_revisionThreadId_idx" ON "ArticleVersion"("revisionThreadId");
CREATE UNIQUE INDEX "ArticleVersion_taskId_versionNumber_key" ON "ArticleVersion"("taskId", "versionNumber");
CREATE TABLE "new_EditorialTask" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "status" TEXT NOT NULL,
    "workflowMode" TEXT NOT NULL,
    "generationMode" TEXT NOT NULL,
    "rawMaterial" TEXT NOT NULL,
    "currentTitle" TEXT,
    "currentVersion" INTEGER NOT NULL DEFAULT 0,
    "revisionCount" INTEGER NOT NULL DEFAULT 0,
    "publicationReadiness" TEXT NOT NULL,
    "requiresManualVerification" BOOLEAN NOT NULL DEFAULT true,
    "blockedReason" TEXT,
    "freshnessCheckEnabled" BOOLEAN NOT NULL DEFAULT false,
    "freshnessWindowHours" INTEGER NOT NULL DEFAULT 48,
    "feedbackStatus" TEXT NOT NULL DEFAULT 'none',
    "knowledgeBaseStatus" TEXT NOT NULL DEFAULT 'not_saved',
    "editorFeedbackJson" TEXT NOT NULL DEFAULT '[]',
    "styleTagsJson" TEXT NOT NULL DEFAULT '[]',
    "knowledgeTagsJson" TEXT NOT NULL DEFAULT '[]',
    "performanceMetricsJson" TEXT,
    "snapshotJson" TEXT NOT NULL,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "archivedAt" DATETIME,
    "workflowRunCount" INTEGER NOT NULL DEFAULT 0,
    "hermesStyleEnabled" BOOLEAN NOT NULL DEFAULT false,
    "hermesLastContextJson" TEXT,
    "hermesLastRetrievedAt" DATETIME
);
INSERT INTO "new_EditorialTask" ("archivedAt", "blockedReason", "createdAt", "currentTitle", "currentVersion", "editorFeedbackJson", "feedbackStatus", "freshnessCheckEnabled", "freshnessWindowHours", "generationMode", "id", "isArchived", "knowledgeBaseStatus", "knowledgeTagsJson", "performanceMetricsJson", "publicationReadiness", "rawMaterial", "requiresManualVerification", "revisionCount", "snapshotJson", "status", "styleTagsJson", "updatedAt", "workflowMode", "workflowRunCount") SELECT "archivedAt", "blockedReason", "createdAt", "currentTitle", "currentVersion", "editorFeedbackJson", "feedbackStatus", "freshnessCheckEnabled", "freshnessWindowHours", "generationMode", "id", "isArchived", "knowledgeBaseStatus", "knowledgeTagsJson", "performanceMetricsJson", "publicationReadiness", "rawMaterial", "requiresManualVerification", "revisionCount", "snapshotJson", "status", "styleTagsJson", "updatedAt", "workflowMode", "workflowRunCount" FROM "EditorialTask";
DROP TABLE "EditorialTask";
ALTER TABLE "new_EditorialTask" RENAME TO "EditorialTask";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "HermesSyncRecord_taskId_idx" ON "HermesSyncRecord"("taskId");

-- CreateIndex
CREATE INDEX "HermesSyncRecord_versionId_idx" ON "HermesSyncRecord"("versionId");

-- CreateIndex
CREATE UNIQUE INDEX "HermesSyncRecord_versionId_syncType_payloadHash_key" ON "HermesSyncRecord"("versionId", "syncType", "payloadHash");

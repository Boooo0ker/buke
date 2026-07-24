-- CreateTable
CREATE TABLE "RevisionThread" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "baseVersionId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "RevisionThread_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "EditorialTask" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "RevisionThread_baseVersionId_fkey" FOREIGN KEY ("baseVersionId") REFERENCES "ArticleVersion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RevisionMessage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "threadId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "metadataJson" TEXT,
    "linkedArticleVersionId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RevisionMessage_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "RevisionThread" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "RevisionMessage_linkedArticleVersionId_fkey" FOREIGN KEY ("linkedArticleVersionId") REFERENCES "ArticleVersion" ("id") ON DELETE SET NULL ON UPDATE CASCADE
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
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ArticleVersion_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "EditorialTask" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ArticleVersion_workflowRunId_fkey" FOREIGN KEY ("workflowRunId") REFERENCES "WorkflowRun" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ArticleVersion_parentVersionId_fkey" FOREIGN KEY ("parentVersionId") REFERENCES "ArticleVersion" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ArticleVersion_revisionThreadId_fkey" FOREIGN KEY ("revisionThreadId") REFERENCES "RevisionThread" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_ArticleVersion" ("body", "conclusion", "createdAt", "factualWarningsJson", "generatedBy", "generationModel", "id", "isCurrent", "lead", "outlineJson", "taskId", "title", "versionNumber", "workflowRunId", "writingNotesJson") SELECT "body", "conclusion", "createdAt", "factualWarningsJson", "generatedBy", "generationModel", "id", "isCurrent", "lead", "outlineJson", "taskId", "title", "versionNumber", "workflowRunId", "writingNotesJson" FROM "ArticleVersion";
DROP TABLE "ArticleVersion";
ALTER TABLE "new_ArticleVersion" RENAME TO "ArticleVersion";
CREATE INDEX "ArticleVersion_workflowRunId_idx" ON "ArticleVersion"("workflowRunId");
CREATE INDEX "ArticleVersion_parentVersionId_idx" ON "ArticleVersion"("parentVersionId");
CREATE INDEX "ArticleVersion_revisionThreadId_idx" ON "ArticleVersion"("revisionThreadId");
CREATE UNIQUE INDEX "ArticleVersion_taskId_versionNumber_key" ON "ArticleVersion"("taskId", "versionNumber");
CREATE TABLE "new_SavedDataCheckReport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "workflowRunId" TEXT,
    "articleVersionId" TEXT,
    "checkedAt" DATETIME NOT NULL,
    "checkerType" TEXT NOT NULL,
    "overallRiskLevel" TEXT NOT NULL,
    "publicationRecommendation" TEXT NOT NULL,
    "publicationReadiness" TEXT NOT NULL,
    "sourceTextCheckPassed" BOOLEAN NOT NULL,
    "requiresManualVerification" BOOLEAN NOT NULL,
    "externalVerificationPerformed" BOOLEAN NOT NULL DEFAULT false,
    "freshnessCheckEnabled" BOOLEAN NOT NULL,
    "freshnessCheckResult" TEXT NOT NULL,
    "supportedClaimsCount" INTEGER NOT NULL,
    "riskyClaimsCount" INTEGER NOT NULL,
    "blockedClaimsCount" INTEGER NOT NULL,
    "staleCoreDataCount" INTEGER NOT NULL,
    "reportJson" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SavedDataCheckReport_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "EditorialTask" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "SavedDataCheckReport_workflowRunId_fkey" FOREIGN KEY ("workflowRunId") REFERENCES "WorkflowRun" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "SavedDataCheckReport_articleVersionId_fkey" FOREIGN KEY ("articleVersionId") REFERENCES "ArticleVersion" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_SavedDataCheckReport" ("articleVersionId", "blockedClaimsCount", "checkedAt", "checkerType", "createdAt", "externalVerificationPerformed", "freshnessCheckEnabled", "freshnessCheckResult", "id", "overallRiskLevel", "publicationReadiness", "publicationRecommendation", "reportJson", "requiresManualVerification", "riskyClaimsCount", "sourceTextCheckPassed", "staleCoreDataCount", "supportedClaimsCount", "taskId", "workflowRunId") SELECT "articleVersionId", "blockedClaimsCount", "checkedAt", "checkerType", "createdAt", "externalVerificationPerformed", "freshnessCheckEnabled", "freshnessCheckResult", "id", "overallRiskLevel", "publicationReadiness", "publicationRecommendation", "reportJson", "requiresManualVerification", "riskyClaimsCount", "sourceTextCheckPassed", "staleCoreDataCount", "supportedClaimsCount", "taskId", "workflowRunId" FROM "SavedDataCheckReport";
DROP TABLE "SavedDataCheckReport";
ALTER TABLE "new_SavedDataCheckReport" RENAME TO "SavedDataCheckReport";
CREATE INDEX "SavedDataCheckReport_taskId_idx" ON "SavedDataCheckReport"("taskId");
CREATE INDEX "SavedDataCheckReport_workflowRunId_idx" ON "SavedDataCheckReport"("workflowRunId");
CREATE INDEX "SavedDataCheckReport_articleVersionId_idx" ON "SavedDataCheckReport"("articleVersionId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "RevisionThread_taskId_idx" ON "RevisionThread"("taskId");

-- CreateIndex
CREATE INDEX "RevisionThread_baseVersionId_idx" ON "RevisionThread"("baseVersionId");

-- CreateIndex
CREATE INDEX "RevisionMessage_threadId_idx" ON "RevisionMessage"("threadId");

-- CreateIndex
CREATE INDEX "RevisionMessage_linkedArticleVersionId_idx" ON "RevisionMessage"("linkedArticleVersionId");

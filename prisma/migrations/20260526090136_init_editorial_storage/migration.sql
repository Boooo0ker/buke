-- CreateTable
CREATE TABLE "EditorialTask" (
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
    "workflowRunCount" INTEGER NOT NULL DEFAULT 0
);

-- CreateTable
CREATE TABLE "SavedSourceDocument" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "publisher" TEXT NOT NULL,
    "publishedAt" DATETIME,
    "url" TEXT,
    "content" TEXT NOT NULL,
    "externallyFetched" BOOLEAN NOT NULL DEFAULT false,
    "externalVerificationStatus" TEXT NOT NULL DEFAULT 'not_performed',
    "note" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SavedSourceDocument_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "EditorialTask" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WorkflowRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "workflowMode" TEXT NOT NULL,
    "passMode" TEXT NOT NULL,
    "generationMode" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL,
    "finishedAt" DATETIME,
    "errorMessage" TEXT,
    "blockedReason" TEXT,
    "runSnapshotJson" TEXT,
    CONSTRAINT "WorkflowRun_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "EditorialTask" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SavedAgentRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workflowRunId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "executionType" TEXT NOT NULL,
    "startedAt" DATETIME,
    "finishedAt" DATETIME,
    "durationMs" INTEGER,
    "summary" TEXT NOT NULL,
    "outputJson" TEXT NOT NULL,
    "errorMessage" TEXT,
    CONSTRAINT "SavedAgentRun_workflowRunId_fkey" FOREIGN KEY ("workflowRunId") REFERENCES "WorkflowRun" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ArticleVersion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "workflowRunId" TEXT NOT NULL,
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
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ArticleVersion_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "EditorialTask" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ArticleVersion_workflowRunId_fkey" FOREIGN KEY ("workflowRunId") REFERENCES "WorkflowRun" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SavedDataCheckReport" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "workflowRunId" TEXT NOT NULL,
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
    CONSTRAINT "SavedDataCheckReport_workflowRunId_fkey" FOREIGN KEY ("workflowRunId") REFERENCES "WorkflowRun" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "SavedDataCheckReport_articleVersionId_fkey" FOREIGN KEY ("articleVersionId") REFERENCES "ArticleVersion" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "SavedSourceDocument_taskId_idx" ON "SavedSourceDocument"("taskId");

-- CreateIndex
CREATE INDEX "WorkflowRun_taskId_idx" ON "WorkflowRun"("taskId");

-- CreateIndex
CREATE INDEX "SavedAgentRun_workflowRunId_idx" ON "SavedAgentRun"("workflowRunId");

-- CreateIndex
CREATE UNIQUE INDEX "SavedAgentRun_workflowRunId_agentId_key" ON "SavedAgentRun"("workflowRunId", "agentId");

-- CreateIndex
CREATE INDEX "ArticleVersion_workflowRunId_idx" ON "ArticleVersion"("workflowRunId");

-- CreateIndex
CREATE UNIQUE INDEX "ArticleVersion_taskId_versionNumber_key" ON "ArticleVersion"("taskId", "versionNumber");

-- CreateIndex
CREATE INDEX "SavedDataCheckReport_taskId_idx" ON "SavedDataCheckReport"("taskId");

-- CreateIndex
CREATE INDEX "SavedDataCheckReport_workflowRunId_idx" ON "SavedDataCheckReport"("workflowRunId");

-- CreateIndex
CREATE UNIQUE INDEX "SavedDataCheckReport_workflowRunId_checkerType_key" ON "SavedDataCheckReport"("workflowRunId", "checkerType");

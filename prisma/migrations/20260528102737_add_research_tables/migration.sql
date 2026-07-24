-- CreateTable
CREATE TABLE "ResearchSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "triggeredBy" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'searching',
    "provider" TEXT NOT NULL,
    "queryPlanJson" TEXT NOT NULL,
    "gapsJson" TEXT NOT NULL,
    "resultSummary" TEXT,
    "errorMessage" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ResearchSession_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "EditorialTask" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SavedExternalSourceCandidate" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "gapId" TEXT,
    "title" TEXT NOT NULL,
    "publisher" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "publishedAt" DATETIME,
    "retrievedAt" DATETIME NOT NULL,
    "sourceType" TEXT NOT NULL,
    "reliabilityTier" TEXT NOT NULL,
    "reliabilityReason" TEXT NOT NULL,
    "rawContent" TEXT NOT NULL,
    "evidenceSnippetsJson" TEXT NOT NULL,
    "supportedGapIdsJson" TEXT NOT NULL,
    "recommendedForAdoption" BOOLEAN NOT NULL DEFAULT false,
    "adopted" BOOLEAN NOT NULL DEFAULT false,
    "adoptionReason" TEXT,
    "externalRetrievalStatus" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SavedExternalSourceCandidate_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ResearchSession" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "SavedExternalSourceCandidate_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "EditorialTask" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ResearchSession_taskId_idx" ON "ResearchSession"("taskId");

-- CreateIndex
CREATE INDEX "SavedExternalSourceCandidate_sessionId_idx" ON "SavedExternalSourceCandidate"("sessionId");

-- CreateIndex
CREATE INDEX "SavedExternalSourceCandidate_taskId_idx" ON "SavedExternalSourceCandidate"("taskId");

-- CreateIndex
CREATE INDEX "SavedExternalSourceCandidate_adopted_idx" ON "SavedExternalSourceCandidate"("adopted");

-- CreateTable
CREATE TABLE "TopicScanSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "status" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "timeWindowHours" INTEGER NOT NULL,
    "categoriesJson" TEXT NOT NULL,
    "queryPlanJson" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL,
    "completedAt" DATETIME,
    "totalRawResults" INTEGER NOT NULL DEFAULT 0,
    "deduplicatedTopicCount" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "SavedTopicCandidate" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scanSessionId" TEXT NOT NULL,
    "eventClusterKey" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "headline" TEXT NOT NULL,
    "eventSummary" TEXT NOT NULL,
    "companiesMentionedJson" TEXT NOT NULL,
    "productsOrTechnologiesJson" TEXT NOT NULL,
    "primarySourceId" TEXT,
    "bestSourceTier" TEXT NOT NULL,
    "publishedAt" DATETIME,
    "scoreTotal" INTEGER NOT NULL,
    "scoreBreakdownJson" TEXT NOT NULL,
    "recommendedAngle" TEXT NOT NULL,
    "proposedTitlesJson" TEXT NOT NULL,
    "platformSuitabilityJson" TEXT NOT NULL,
    "factsAvailableJson" TEXT NOT NULL,
    "informationGapsJson" TEXT NOT NULL,
    "riskWarningsJson" TEXT NOT NULL,
    "relatedArticleTaskId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SavedTopicCandidate_scanSessionId_fkey" FOREIGN KEY ("scanSessionId") REFERENCES "TopicScanSession" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "SavedTopicCandidate_relatedArticleTaskId_fkey" FOREIGN KEY ("relatedArticleTaskId") REFERENCES "EditorialTask" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SavedTopicSource" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "topicCandidateId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "publisher" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "publishedAt" DATETIME,
    "retrievedAt" DATETIME NOT NULL,
    "rawContent" TEXT NOT NULL,
    "evidenceSnippetsJson" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceTier" TEXT NOT NULL,
    "tierReason" TEXT NOT NULL,
    "isPrimarySource" BOOLEAN NOT NULL,
    "canSupportArticleCreation" BOOLEAN NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SavedTopicSource_topicCandidateId_fkey" FOREIGN KEY ("topicCandidateId") REFERENCES "SavedTopicCandidate" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "TopicScanSession_status_idx" ON "TopicScanSession"("status");

-- CreateIndex
CREATE INDEX "TopicScanSession_startedAt_idx" ON "TopicScanSession"("startedAt");

-- CreateIndex
CREATE INDEX "SavedTopicCandidate_scanSessionId_idx" ON "SavedTopicCandidate"("scanSessionId");

-- CreateIndex
CREATE INDEX "SavedTopicCandidate_category_idx" ON "SavedTopicCandidate"("category");

-- CreateIndex
CREATE INDEX "SavedTopicCandidate_status_idx" ON "SavedTopicCandidate"("status");

-- CreateIndex
CREATE INDEX "SavedTopicCandidate_bestSourceTier_idx" ON "SavedTopicCandidate"("bestSourceTier");

-- CreateIndex
CREATE INDEX "SavedTopicCandidate_scoreTotal_idx" ON "SavedTopicCandidate"("scoreTotal");

-- CreateIndex
CREATE INDEX "SavedTopicCandidate_publishedAt_idx" ON "SavedTopicCandidate"("publishedAt");

-- CreateIndex
CREATE INDEX "SavedTopicCandidate_relatedArticleTaskId_idx" ON "SavedTopicCandidate"("relatedArticleTaskId");

-- CreateIndex
CREATE INDEX "SavedTopicSource_topicCandidateId_idx" ON "SavedTopicSource"("topicCandidateId");

-- CreateIndex
CREATE INDEX "SavedTopicSource_sourceTier_idx" ON "SavedTopicSource"("sourceTier");

-- CreateIndex
CREATE INDEX "SavedTopicSource_url_idx" ON "SavedTopicSource"("url");

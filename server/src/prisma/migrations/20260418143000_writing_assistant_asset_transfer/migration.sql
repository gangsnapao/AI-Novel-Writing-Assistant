-- CreateTable
CREATE TABLE "WritingAssistantAssetPackage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workflowRunId" TEXT NOT NULL,
    "workflowRunStepId" TEXT NOT NULL,
    "assetType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "payloadJson" TEXT NOT NULL,
    "recommendedBindingsJson" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "sentThreadId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "WritingAssistantAssetPackage_workflowRunId_fkey" FOREIGN KEY ("workflowRunId") REFERENCES "WorkflowRun" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "WritingAssistantAssetPackage_workflowRunStepId_fkey" FOREIGN KEY ("workflowRunStepId") REFERENCES "WorkflowRunStep" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CreativeHubDraftAsset" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "threadId" TEXT NOT NULL,
    "sourcePackageId" TEXT NOT NULL,
    "assetType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "normalizedPayloadJson" TEXT,
    "mergeNotes" TEXT,
    "targetNovelId" TEXT,
    "targetWorldId" TEXT,
    "targetChapterId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'incoming',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CreativeHubDraftAsset_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "CreativeHubThread" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CreativeHubDraftAsset_sourcePackageId_fkey" FOREIGN KEY ("sourcePackageId") REFERENCES "WritingAssistantAssetPackage" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CreativeHubApplyRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "threadId" TEXT NOT NULL,
    "draftAssetId" TEXT NOT NULL,
    "assetType" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "diffSummary" TEXT NOT NULL,
    "beforeSnapshotJson" TEXT,
    "afterSnapshotJson" TEXT,
    "createdBy" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CreativeHubApplyRecord_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "CreativeHubThread" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CreativeHubApplyRecord_draftAssetId_fkey" FOREIGN KEY ("draftAssetId") REFERENCES "CreativeHubDraftAsset" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "WritingAssistantAssetPackage_workflowRunStepId_assetType_key" ON "WritingAssistantAssetPackage"("workflowRunStepId", "assetType");

-- CreateIndex
CREATE INDEX "WritingAssistantAssetPackage_workflowRunId_idx" ON "WritingAssistantAssetPackage"("workflowRunId");

-- CreateIndex
CREATE INDEX "WritingAssistantAssetPackage_workflowRunStepId_idx" ON "WritingAssistantAssetPackage"("workflowRunStepId");

-- CreateIndex
CREATE INDEX "WritingAssistantAssetPackage_assetType_idx" ON "WritingAssistantAssetPackage"("assetType");

-- CreateIndex
CREATE INDEX "WritingAssistantAssetPackage_status_idx" ON "WritingAssistantAssetPackage"("status");

-- CreateIndex
CREATE UNIQUE INDEX "CreativeHubDraftAsset_threadId_sourcePackageId_key" ON "CreativeHubDraftAsset"("threadId", "sourcePackageId");

-- CreateIndex
CREATE INDEX "CreativeHubDraftAsset_threadId_createdAt_idx" ON "CreativeHubDraftAsset"("threadId", "createdAt");

-- CreateIndex
CREATE INDEX "CreativeHubDraftAsset_sourcePackageId_idx" ON "CreativeHubDraftAsset"("sourcePackageId");

-- CreateIndex
CREATE INDEX "CreativeHubDraftAsset_status_idx" ON "CreativeHubDraftAsset"("status");

-- CreateIndex
CREATE INDEX "CreativeHubApplyRecord_threadId_createdAt_idx" ON "CreativeHubApplyRecord"("threadId", "createdAt");

-- CreateIndex
CREATE INDEX "CreativeHubApplyRecord_draftAssetId_idx" ON "CreativeHubApplyRecord"("draftAssetId");

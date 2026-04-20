-- CreateTable
CREATE TABLE "WorkflowSavedResult" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "runId" TEXT NOT NULL,
    "stepId" TEXT NOT NULL,
    "stepSeq" INTEGER NOT NULL,
    "stepNodeId" TEXT NOT NULL,
    "stepNodeName" TEXT NOT NULL,
    "agentProfileId" TEXT,
    "title" TEXT NOT NULL,
    "note" TEXT,
    "summary" TEXT,
    "outputSnapshotJson" TEXT,
    "composedPrompt" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "WorkflowSavedResult_runId_fkey" FOREIGN KEY ("runId") REFERENCES "WorkflowRun" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "WorkflowSavedResult_stepId_fkey" FOREIGN KEY ("stepId") REFERENCES "WorkflowRunStep" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "WorkflowSavedResult_runId_createdAt_idx" ON "WorkflowSavedResult"("runId", "createdAt");

-- CreateIndex
CREATE INDEX "WorkflowSavedResult_stepId_createdAt_idx" ON "WorkflowSavedResult"("stepId", "createdAt");

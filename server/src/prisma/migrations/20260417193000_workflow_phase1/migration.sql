-- CreateTable
CREATE TABLE "WorkflowTemplate" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "scope" TEXT NOT NULL DEFAULT 'user',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "tagsJson" TEXT,
    "draftDefinitionJson" TEXT NOT NULL,
    "publishedDefinitionJson" TEXT,
    "latestVersion" INTEGER,
    "publishedVersionId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "WorkflowTemplate_publishedVersionId_fkey" FOREIGN KEY ("publishedVersionId") REFERENCES "WorkflowVersion" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WorkflowVersion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "templateId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "definitionJson" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WorkflowVersion_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "WorkflowTemplate" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AgentProfile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "defaultModelRoute" TEXT NOT NULL,
    "defaultPromptAssetKey" TEXT,
    "allowedNodeTypesJson" TEXT NOT NULL,
    "toolCapabilitiesJson" TEXT,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "PromptTemplate" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "key" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "scope" TEXT NOT NULL DEFAULT 'user',
    "status" TEXT NOT NULL DEFAULT 'active',
    "content" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "PromptBinding" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "promptTemplateId" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "priority" INTEGER NOT NULL DEFAULT 100,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "PromptBinding_promptTemplateId_fkey" FOREIGN KEY ("promptTemplateId") REFERENCES "PromptTemplate" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WorkflowRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "templateId" TEXT NOT NULL,
    "workflowVersionId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "templateName" TEXT NOT NULL,
    "currentNodeId" TEXT,
    "projectId" TEXT,
    "runtimePromptOverride" TEXT,
    "inputJson" TEXT,
    "outputJson" TEXT,
    "contextJson" TEXT,
    "timelineJson" TEXT,
    "error" TEXT,
    "startedAt" DATETIME,
    "finishedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "WorkflowRun_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "WorkflowTemplate" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "WorkflowRun_workflowVersionId_fkey" FOREIGN KEY ("workflowVersionId") REFERENCES "WorkflowVersion" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WorkflowRunStep" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "runId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "nodeId" TEXT NOT NULL,
    "nodeName" TEXT NOT NULL,
    "nodeType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "agentProfileId" TEXT,
    "promptBindingId" TEXT,
    "inputPolicy" TEXT,
    "reviewPolicy" TEXT NOT NULL DEFAULT 'none',
    "inputSnapshotJson" TEXT,
    "outputSnapshotJson" TEXT,
    "composedPrompt" TEXT,
    "composedPromptMetaJson" TEXT,
    "provider" TEXT,
    "model" TEXT,
    "summary" TEXT,
    "issuesJson" TEXT,
    "error" TEXT,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "startedAt" DATETIME,
    "finishedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "WorkflowRunStep_runId_fkey" FOREIGN KEY ("runId") REFERENCES "WorkflowRun" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "WorkflowRunStep_agentProfileId_fkey" FOREIGN KEY ("agentProfileId") REFERENCES "AgentProfile" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "WorkflowRunStep_promptBindingId_fkey" FOREIGN KEY ("promptBindingId") REFERENCES "PromptBinding" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ReviewRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "runId" TEXT NOT NULL,
    "stepId" TEXT NOT NULL,
    "policy" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "decisionNote" TEXT,
    "retryStrategy" TEXT,
    "reviewer" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ReviewRecord_runId_fkey" FOREIGN KEY ("runId") REFERENCES "WorkflowRun" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReviewRecord_stepId_fkey" FOREIGN KEY ("stepId") REFERENCES "WorkflowRunStep" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowTemplate_key_key" ON "WorkflowTemplate"("key");

-- CreateIndex
CREATE INDEX "WorkflowTemplate_scope_status_updatedAt_idx" ON "WorkflowTemplate"("scope", "status", "updatedAt");

-- CreateIndex
CREATE INDEX "WorkflowTemplate_isSystem_status_updatedAt_idx" ON "WorkflowTemplate"("isSystem", "status", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowVersion_templateId_version_key" ON "WorkflowVersion"("templateId", "version");

-- CreateIndex
CREATE INDEX "WorkflowVersion_templateId_createdAt_idx" ON "WorkflowVersion"("templateId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AgentProfile_key_key" ON "AgentProfile"("key");

-- CreateIndex
CREATE INDEX "AgentProfile_isSystem_isActive_updatedAt_idx" ON "AgentProfile"("isSystem", "isActive", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PromptTemplate_key_key" ON "PromptTemplate"("key");

-- CreateIndex
CREATE INDEX "PromptTemplate_scope_status_updatedAt_idx" ON "PromptTemplate"("scope", "status", "updatedAt");

-- CreateIndex
CREATE INDEX "PromptBinding_promptTemplateId_idx" ON "PromptBinding"("promptTemplateId");

-- CreateIndex
CREATE INDEX "PromptBinding_targetType_targetId_enabled_priority_idx" ON "PromptBinding"("targetType", "targetId", "enabled", "priority");

-- CreateIndex
CREATE INDEX "WorkflowRun_templateId_createdAt_idx" ON "WorkflowRun"("templateId", "createdAt");

-- CreateIndex
CREATE INDEX "WorkflowRun_workflowVersionId_idx" ON "WorkflowRun"("workflowVersionId");

-- CreateIndex
CREATE INDEX "WorkflowRun_status_updatedAt_idx" ON "WorkflowRun"("status", "updatedAt");

-- CreateIndex
CREATE INDEX "WorkflowRun_projectId_createdAt_idx" ON "WorkflowRun"("projectId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowRunStep_runId_seq_key" ON "WorkflowRunStep"("runId", "seq");

-- CreateIndex
CREATE INDEX "WorkflowRunStep_runId_nodeId_idx" ON "WorkflowRunStep"("runId", "nodeId");

-- CreateIndex
CREATE INDEX "WorkflowRunStep_status_updatedAt_idx" ON "WorkflowRunStep"("status", "updatedAt");

-- CreateIndex
CREATE INDEX "WorkflowRunStep_agentProfileId_idx" ON "WorkflowRunStep"("agentProfileId");

-- CreateIndex
CREATE INDEX "WorkflowRunStep_promptBindingId_idx" ON "WorkflowRunStep"("promptBindingId");

-- CreateIndex
CREATE INDEX "ReviewRecord_runId_status_createdAt_idx" ON "ReviewRecord"("runId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "ReviewRecord_stepId_status_createdAt_idx" ON "ReviewRecord"("stepId", "status", "createdAt");

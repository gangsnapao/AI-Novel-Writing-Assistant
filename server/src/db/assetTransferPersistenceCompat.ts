import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

let ensureAssetTransferPersistencePromise: Promise<void> | null = null;

export function isPrismaTableMissingError(error: unknown): error is Prisma.PrismaClientKnownRequestError {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2021";
}

async function createAssetTransferTables(): Promise<void> {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "WritingAssistantAssetPackage" (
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
  `);
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "WritingAssistantAssetPackage_workflowRunStepId_assetType_key"
    ON "WritingAssistantAssetPackage"("workflowRunStepId", "assetType");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "WritingAssistantAssetPackage_workflowRunId_idx"
    ON "WritingAssistantAssetPackage"("workflowRunId");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "WritingAssistantAssetPackage_workflowRunStepId_idx"
    ON "WritingAssistantAssetPackage"("workflowRunStepId");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "WritingAssistantAssetPackage_assetType_idx"
    ON "WritingAssistantAssetPackage"("assetType");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "WritingAssistantAssetPackage_status_idx"
    ON "WritingAssistantAssetPackage"("status");
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "CreativeHubDraftAsset" (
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
  `);
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "CreativeHubDraftAsset_threadId_sourcePackageId_key"
    ON "CreativeHubDraftAsset"("threadId", "sourcePackageId");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "CreativeHubDraftAsset_threadId_createdAt_idx"
    ON "CreativeHubDraftAsset"("threadId", "createdAt");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "CreativeHubDraftAsset_sourcePackageId_idx"
    ON "CreativeHubDraftAsset"("sourcePackageId");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "CreativeHubDraftAsset_status_idx"
    ON "CreativeHubDraftAsset"("status");
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "CreativeHubApplyRecord" (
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
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "CreativeHubApplyRecord_threadId_createdAt_idx"
    ON "CreativeHubApplyRecord"("threadId", "createdAt");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "CreativeHubApplyRecord_draftAssetId_idx"
    ON "CreativeHubApplyRecord"("draftAssetId");
  `);
}

export async function ensureAssetTransferPersistence(): Promise<void> {
  if (ensureAssetTransferPersistencePromise) {
    return ensureAssetTransferPersistencePromise;
  }

  ensureAssetTransferPersistencePromise = createAssetTransferTables().catch((error) => {
    ensureAssetTransferPersistencePromise = null;
    throw error;
  });

  return ensureAssetTransferPersistencePromise;
}

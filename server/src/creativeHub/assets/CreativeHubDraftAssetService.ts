import type { CreativeHubDraftAsset } from "@ai-novel/shared/types/creativeHubAssets";
import type {
  CreativeHubIncomingAssetSummary,
  CreativeHubThreadMetadata,
} from "@ai-novel/shared/types/creativeHub";
import { prisma } from "../../db/prisma";
import { ensureAssetTransferPersistence, isPrismaTableMissingError } from "../../db/assetTransferPersistenceCompat";
import { AppError } from "../../middleware/errorHandler";
import {
  mapCreativeHubDraftAssetRow,
  mapWritingAssistantAssetPackageRow,
} from "../../Writing-Assistant/integration/AssetPackageMapper";

function normalizeCreativeHubAssetPersistenceError(error: unknown): never {
  if (isPrismaTableMissingError(error)) {
    throw new AppError("Creative Hub 资产表仍未就绪，请检查当前数据库文件是否可写。", 500);
  }
  throw error;
}

function safeParseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value?.trim()) {
    return fallback;
  }
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function buildIncomingAssetSummary(asset: CreativeHubDraftAsset): CreativeHubIncomingAssetSummary {
  return {
    draftAssetId: asset.id,
    sourcePackageId: asset.sourcePackageId,
    assetType: asset.assetType,
    title: asset.title,
    sourceWorkflowRunId: asset.sourceWorkflowRunId,
    sourceStepId: asset.sourceStepId,
    targetNovelId: asset.targetNovelId,
    targetWorldId: asset.targetWorldId,
    targetChapterId: asset.targetChapterId,
    receivedAt: asset.updatedAt,
  };
}

export class CreativeHubDraftAssetService {
  async listThreadAssets(threadId: string): Promise<CreativeHubDraftAsset[]> {
    await ensureAssetTransferPersistence();
    const thread = await prisma.creativeHubThread.findUnique({
      where: { id: threadId },
      select: { id: true },
    });
    if (!thread) {
      throw new AppError("Creative Hub 线程不存在。", 404);
    }

    try {
      const rows = await prisma.creativeHubDraftAsset.findMany({
        where: { threadId },
        include: {
          sourcePackage: {
            select: {
              workflowRunId: true,
              workflowRunStepId: true,
            },
          },
        },
        orderBy: [
          { createdAt: "desc" },
          { updatedAt: "desc" },
        ],
      });

      return rows.map((row) => mapCreativeHubDraftAssetRow(row));
    } catch (error) {
      normalizeCreativeHubAssetPersistenceError(error);
    }
  }

  async createFromPackage(threadId: string, sourcePackageId: string): Promise<CreativeHubDraftAsset> {
    await ensureAssetTransferPersistence();
    const [thread, sourcePackage] = await Promise.all([
      prisma.creativeHubThread.findUnique({
        where: { id: threadId },
      }),
      prisma.writingAssistantAssetPackage.findUnique({
        where: { id: sourcePackageId },
      }),
    ]);

    if (!thread) {
      throw new AppError("Creative Hub 线程不存在。", 404);
    }
    if (!sourcePackage) {
      throw new AppError("资产包不存在。", 404);
    }

    const mappedSourcePackage = mapWritingAssistantAssetPackageRow(sourcePackage);
    const threadBindings = safeParseJson<Record<string, string | null | string[]>>(thread.resourceBindingsJson, {});

    try {
      const row = await prisma.creativeHubDraftAsset.upsert({
        where: {
          threadId_sourcePackageId: {
            threadId,
            sourcePackageId,
          },
        },
        create: {
          threadId,
          sourcePackageId,
          assetType: sourcePackage.assetType,
          title: sourcePackage.title,
          summary: sourcePackage.summary,
          normalizedPayloadJson: JSON.stringify(mappedSourcePackage.payload.normalizedDraft ?? mappedSourcePackage.payload.rawOutputSnapshot ?? null),
          targetNovelId: mappedSourcePackage.recommendedBindings.novelId
            ?? (typeof threadBindings.novelId === "string" ? threadBindings.novelId : null),
          targetWorldId: mappedSourcePackage.recommendedBindings.worldId
            ?? (typeof threadBindings.worldId === "string" ? threadBindings.worldId : null),
          targetChapterId: mappedSourcePackage.recommendedBindings.chapterId
            ?? (typeof threadBindings.chapterId === "string" ? threadBindings.chapterId : null),
          status: "incoming",
        },
        update: {
          assetType: sourcePackage.assetType,
          title: sourcePackage.title,
          summary: sourcePackage.summary,
          normalizedPayloadJson: JSON.stringify(mappedSourcePackage.payload.normalizedDraft ?? mappedSourcePackage.payload.rawOutputSnapshot ?? null),
          targetNovelId: mappedSourcePackage.recommendedBindings.novelId
            ?? (typeof threadBindings.novelId === "string" ? threadBindings.novelId : null),
          targetWorldId: mappedSourcePackage.recommendedBindings.worldId
            ?? (typeof threadBindings.worldId === "string" ? threadBindings.worldId : null),
          targetChapterId: mappedSourcePackage.recommendedBindings.chapterId
            ?? (typeof threadBindings.chapterId === "string" ? threadBindings.chapterId : null),
          status: "incoming",
        },
        include: {
          sourcePackage: {
            select: {
              workflowRunId: true,
              workflowRunStepId: true,
            },
          },
        },
      });

      const mapped = mapCreativeHubDraftAssetRow(row);
      const threadAssets = await prisma.creativeHubDraftAsset.findMany({
        where: { threadId },
        select: {
          assetType: true,
        },
      });
      const assetCountsByType = threadAssets.reduce<Record<string, number>>((accumulator, item) => {
        accumulator[item.assetType] = (accumulator[item.assetType] ?? 0) + 1;
        return accumulator;
      }, {});
      const existingMetadata = safeParseJson<CreativeHubThreadMetadata | null>(thread.metadataJson, null);
      await prisma.creativeHubThread.update({
        where: { id: threadId },
        data: {
          metadataJson: JSON.stringify({
            ...(existingMetadata ?? {}),
            latestIncomingAsset: buildIncomingAssetSummary(mapped),
            incomingAssetCount: threadAssets.length,
            assetCountsByType,
          } satisfies CreativeHubThreadMetadata),
        },
      });

      return mapped;
    } catch (error) {
      normalizeCreativeHubAssetPersistenceError(error);
    }
  }
}

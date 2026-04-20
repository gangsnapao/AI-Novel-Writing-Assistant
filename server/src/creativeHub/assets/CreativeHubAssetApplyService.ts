import type {
  ApplyDraftAssetRequest,
  CreativeHubApplyRecord,
  CreativeHubApplyResult,
  CreativeHubDraftAsset,
} from "@ai-novel/shared/types/creativeHubAssets";
import { prisma } from "../../db/prisma";
import { ensureAssetTransferPersistence, isPrismaTableMissingError } from "../../db/assetTransferPersistenceCompat";
import { AppError } from "../../middleware/errorHandler";
import {
  mapCreativeHubApplyRecordRow,
  mapCreativeHubDraftAssetRow,
} from "../../Writing-Assistant/integration/AssetPackageMapper";
import { ApplyChapterPackageService } from "../../services/novel/integration/ApplyChapterPackageService";
import { ApplyCharacterPackageService } from "../../services/novel/integration/ApplyCharacterPackageService";
import { type ApplyIntegrationRecordInput, safeJsonStringify } from "../../services/novel/integration/applyShared";
import { ApplyWorldPackageService } from "../../services/novel/integration/ApplyWorldPackageService";

function normalizeCreativeHubAssetPersistenceError(error: unknown): never {
  if (isPrismaTableMissingError(error)) {
    throw new AppError("Creative Hub 资产表仍未就绪，请检查当前数据库文件是否可写。", 500);
  }
  throw error;
}

function appendMergeNotes(existing: string | null | undefined, note: string): string {
  const normalized = existing?.trim();
  if (!normalized) {
    return note;
  }
  return `${normalized}\n${note}`;
}

export class CreativeHubAssetApplyService {
  private readonly applyWorldPackageService = new ApplyWorldPackageService();

  private readonly applyCharacterPackageService = new ApplyCharacterPackageService();

  private readonly applyChapterPackageService = new ApplyChapterPackageService();

  async listApplyRecords(threadId: string): Promise<CreativeHubApplyRecord[]> {
    await ensureAssetTransferPersistence();
    const thread = await prisma.creativeHubThread.findUnique({
      where: { id: threadId },
      select: { id: true },
    });
    if (!thread) {
      throw new AppError("Creative Hub 线程不存在。", 404);
    }

    try {
      const rows = await prisma.creativeHubApplyRecord.findMany({
        where: { threadId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      });
      return rows.map((row) => mapCreativeHubApplyRecordRow(row));
    } catch (error) {
      normalizeCreativeHubAssetPersistenceError(error);
    }
  }

  async applyDraftAsset(
    threadId: string,
    assetId: string,
    input: ApplyDraftAssetRequest = {},
  ): Promise<CreativeHubApplyResult> {
    await ensureAssetTransferPersistence();

    const asset = await prisma.creativeHubDraftAsset.findFirst({
      where: {
        id: assetId,
        threadId,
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
    if (!asset) {
      throw new AppError("Creative Hub Draft Asset 不存在。", 404);
    }

    if (asset.status === "applied") {
      throw new AppError("当前资产已经应用过，无需重复写入。", 400);
    }
    if (!["refined", "approved_for_apply"].includes(asset.status)) {
      throw new AppError("当前资产尚未完成整理，请先执行 AI 整理后再正式写入。", 400);
    }

    const nextTargetNovelId = input.targetNovelId !== undefined ? input.targetNovelId : asset.targetNovelId;
    const didNovelBindingChange = nextTargetNovelId !== asset.targetNovelId;
    const nextTargetWorldId = input.targetWorldId !== undefined
      ? input.targetWorldId
      : (didNovelBindingChange ? null : asset.targetWorldId);
    const nextTargetChapterId = input.targetChapterId !== undefined
      ? input.targetChapterId
      : (didNovelBindingChange ? null : asset.targetChapterId);

    const preparedAssetRow = await prisma.creativeHubDraftAsset.update({
      where: { id: asset.id },
      data: {
        targetNovelId: nextTargetNovelId,
        targetWorldId: nextTargetWorldId,
        targetChapterId: nextTargetChapterId,
        status: "approved_for_apply",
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

    const preparedAsset = mapCreativeHubDraftAssetRow(preparedAssetRow);
    const applyInputs = await this.applyByAssetType(preparedAsset);

    try {
      const createdRecords = await Promise.all(
        applyInputs.map((record) => prisma.creativeHubApplyRecord.create({
          data: {
            threadId,
            draftAssetId: preparedAsset.id,
            assetType: record.assetType,
            targetType: record.targetType,
            targetId: record.targetId,
            action: record.action,
            diffSummary: record.diffSummary,
            beforeSnapshotJson: safeJsonStringify(record.beforeSnapshot),
            afterSnapshotJson: safeJsonStringify(record.afterSnapshot),
          },
        })),
      );

      const updatedAssetRow = await prisma.creativeHubDraftAsset.update({
        where: { id: preparedAsset.id },
        data: {
          status: "applied",
          mergeNotes: appendMergeNotes(
            preparedAsset.mergeNotes,
            `已于 ${new Date().toISOString()} 正式写入 ${createdRecords.length} 项小说资产。`,
          ),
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

      return {
        draftAsset: mapCreativeHubDraftAssetRow(updatedAssetRow),
        applyRecords: createdRecords.map((row) => mapCreativeHubApplyRecordRow(row)),
      };
    } catch (error) {
      normalizeCreativeHubAssetPersistenceError(error);
    }
  }

  private async applyByAssetType(asset: CreativeHubDraftAsset): Promise<ApplyIntegrationRecordInput[]> {
    switch (asset.assetType) {
      case "world_package":
        return this.applyWorldPackageService.apply(asset);
      case "character_package":
        return this.applyCharacterPackageService.apply(asset);
      case "chapter_package":
        return this.applyChapterPackageService.apply(asset);
      default:
        throw new AppError("暂不支持该资产类型的正式写入。", 400);
    }
  }
}

export const creativeHubAssetApplyService = new CreativeHubAssetApplyService();

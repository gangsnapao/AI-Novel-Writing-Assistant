import type { CreativeHubDraftAsset } from "@ai-novel/shared/types/creativeHubAssets";
import type { CreateWorldInput } from "../../world/worldServiceShared";
import { prisma } from "../../../db/prisma";
import { AppError } from "../../../middleware/errorHandler";
import { WorldService } from "../../world/WorldService";
import { NovelCoreCrudService } from "../novelCoreCrudService";
import { asRecord, type ApplyIntegrationRecordInput, readString } from "./applyShared";

function buildWorldInput(asset: CreativeHubDraftAsset): CreateWorldInput {
  const payload = asRecord(asset.normalizedPayload) ?? {};
  const refinedText = readString(payload, "refinedText");

  return {
    name: readString(payload, "name") ?? asset.title,
    description: readString(payload, "description") ?? readString(payload, "summary") ?? refinedText ?? undefined,
    worldType: readString(payload, "worldType") ?? undefined,
    axioms: readString(payload, "axioms") ?? undefined,
    background: readString(payload, "background") ?? undefined,
    geography: readString(payload, "geography") ?? undefined,
    cultures: readString(payload, "cultures") ?? undefined,
    magicSystem: readString(payload, "magicSystem") ?? undefined,
    politics: readString(payload, "politics") ?? undefined,
    races: readString(payload, "races") ?? undefined,
    religions: readString(payload, "religions") ?? undefined,
    technology: readString(payload, "technology") ?? undefined,
    conflicts: readString(payload, "conflicts") ?? undefined,
    history: readString(payload, "history") ?? undefined,
    economy: readString(payload, "economy") ?? undefined,
    factions: readString(payload, "factions") ?? undefined,
  };
}

export class ApplyWorldPackageService {
  private readonly worldService = new WorldService();

  private readonly novelCoreCrudService = new NovelCoreCrudService();

  async apply(asset: CreativeHubDraftAsset): Promise<ApplyIntegrationRecordInput[]> {
    const targetNovelId = asset.targetNovelId?.trim();
    if (!targetNovelId) {
      throw new AppError("世界观资产尚未绑定目标小说，无法正式写入。", 400);
    }

    const novel = await prisma.novel.findUnique({
      where: { id: targetNovelId },
      select: {
        id: true,
        title: true,
        worldId: true,
      },
    });
    if (!novel) {
      throw new AppError("目标小说不存在，无法应用世界观资产。", 404);
    }

    const worldInput = buildWorldInput(asset);
    const targetWorldId = asset.targetWorldId?.trim() || novel.worldId || null;

    if (targetWorldId) {
      const beforeSnapshot = await prisma.world.findUnique({
        where: { id: targetWorldId },
      });
      if (!beforeSnapshot) {
        if (novel.worldId && novel.worldId === targetWorldId) {
          throw new AppError("目标世界观不存在，无法执行更新。", 404);
        }

        const createdWorld = await this.worldService.createWorld(worldInput);
        await this.novelCoreCrudService.updateNovel(novel.id, {
          worldId: createdWorld.id,
        });

        return [{
          assetType: "world_package",
          targetType: "world",
          targetId: createdWorld.id,
          action: "create",
          diffSummary: `检测到原目标世界观已失效，已为小说《${novel.title}》重新创建并绑定世界观《${createdWorld.name}》。`,
          beforeSnapshot: null,
          afterSnapshot: createdWorld,
        }];
      }

      const updatedWorld = await this.worldService.updateWorld(targetWorldId, worldInput);

      return [{
        assetType: "world_package",
        targetType: "world",
        targetId: updatedWorld.id,
        action: "update",
        diffSummary: `已将世界观资产写入小说《${novel.title}》绑定的世界观《${updatedWorld.name}》。`,
        beforeSnapshot,
        afterSnapshot: updatedWorld,
      }];
    }

    const createdWorld = await this.worldService.createWorld(worldInput);
    await this.novelCoreCrudService.updateNovel(novel.id, {
      worldId: createdWorld.id,
    });

    return [{
      assetType: "world_package",
      targetType: "world",
      targetId: createdWorld.id,
      action: "create",
      diffSummary: `已为小说《${novel.title}》创建并绑定世界观《${createdWorld.name}》。`,
      beforeSnapshot: null,
      afterSnapshot: createdWorld,
    }];
  }
}

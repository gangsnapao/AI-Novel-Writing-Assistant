import type { CharacterGender } from "@ai-novel/shared/types/novelCharacter";
import type { CreativeHubDraftAsset } from "@ai-novel/shared/types/creativeHubAssets";
import type { CharacterInput } from "../novelCoreShared";
import { AppError } from "../../../middleware/errorHandler";
import { NovelCoreCharacterService } from "../novelCoreCharacterService";
import { asRecord, asRecordArray, type ApplyIntegrationRecordInput, readString } from "./applyShared";

function normalizeGender(value: string | null): CharacterGender | undefined {
  if (!value) {
    return undefined;
  }
  if (value === "male" || value === "female" || value === "other" || value === "unknown") {
    return value;
  }
  return undefined;
}

function extractCharacterDrafts(asset: CreativeHubDraftAsset): Record<string, unknown>[] {
  const payload = asRecord(asset.normalizedPayload);
  if (!payload) {
    return [];
  }

  const characters = asRecordArray(payload.characters);
  if (characters.length > 0) {
    return characters;
  }

  return [payload];
}

function buildCharacterInput(source: Record<string, unknown>): CharacterInput {
  return {
    name: readString(source, "name") ?? "未命名角色",
    role: readString(source, "role") ?? "待定",
    gender: normalizeGender(readString(source, "gender")),
    castRole: readString(source, "castRole") ?? undefined,
    storyFunction: readString(source, "storyFunction") ?? undefined,
    relationToProtagonist: readString(source, "relationToProtagonist") ?? undefined,
    personality: readString(source, "personality") ?? undefined,
    background: readString(source, "background") ?? undefined,
    development: readString(source, "development") ?? undefined,
    outerGoal: readString(source, "outerGoal") ?? undefined,
    innerNeed: readString(source, "innerNeed") ?? undefined,
    fear: readString(source, "fear") ?? undefined,
    wound: readString(source, "wound") ?? undefined,
    misbelief: readString(source, "misbelief") ?? undefined,
    secret: readString(source, "secret") ?? undefined,
    moralLine: readString(source, "moralLine") ?? undefined,
    firstImpression: readString(source, "firstImpression") ?? undefined,
    arcStart: readString(source, "arcStart") ?? undefined,
    arcMidpoint: readString(source, "arcMidpoint") ?? undefined,
    arcClimax: readString(source, "arcClimax") ?? undefined,
    arcEnd: readString(source, "arcEnd") ?? undefined,
    currentState: readString(source, "currentState") ?? undefined,
    currentGoal: readString(source, "currentGoal") ?? undefined,
  };
}

export class ApplyCharacterPackageService {
  private readonly characterService = new NovelCoreCharacterService();

  async apply(asset: CreativeHubDraftAsset): Promise<ApplyIntegrationRecordInput[]> {
    const targetNovelId = asset.targetNovelId?.trim();
    if (!targetNovelId) {
      throw new AppError("角色资产尚未绑定目标小说，无法正式写入。", 400);
    }

    const drafts = extractCharacterDrafts(asset);
    if (drafts.length === 0) {
      throw new AppError("角色资产中没有可应用的角色内容。", 400);
    }

    const existingCharacters = await this.characterService.listCharacters(targetNovelId);
    const existingById = new Map(existingCharacters.map((item) => [item.id, item]));
    const existingByName = new Map(existingCharacters.map((item) => [item.name.trim(), item]));

    const records: ApplyIntegrationRecordInput[] = [];

    for (const draft of drafts) {
      const input = buildCharacterInput(draft);
      const explicitCharacterId = readString(draft, "characterId");
      const matched = explicitCharacterId
        ? existingById.get(explicitCharacterId)
        : existingByName.get(input.name.trim());

      if (matched) {
        const updated = await this.characterService.updateCharacter(targetNovelId, matched.id, input);
        existingById.set(updated.id, updated);
        existingByName.set(updated.name.trim(), updated);
        records.push({
          assetType: "character_package",
          targetType: "character",
          targetId: updated.id,
          action: "update",
          diffSummary: `已更新角色《${updated.name}》的正式档案。`,
          beforeSnapshot: matched,
          afterSnapshot: updated,
        });
        continue;
      }

      const created = await this.characterService.createCharacter(targetNovelId, input);
      existingById.set(created.id, created);
      existingByName.set(created.name.trim(), created);
      records.push({
        assetType: "character_package",
        targetType: "character",
        targetId: created.id,
        action: "create",
        diffSummary: `已将角色《${created.name}》写入正式角色资产。`,
        beforeSnapshot: null,
        afterSnapshot: created,
      });
    }

    return records;
  }
}

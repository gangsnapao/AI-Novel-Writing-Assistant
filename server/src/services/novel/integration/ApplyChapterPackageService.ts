import type { CreativeHubDraftAsset } from "@ai-novel/shared/types/creativeHubAssets";
import type { ChapterInput } from "../novelCoreShared";
import { AppError } from "../../../middleware/errorHandler";
import { ChapterService } from "../ChapterService";
import { asRecord, asRecordArray, type ApplyIntegrationRecordInput, readNumber, readString } from "./applyShared";

function extractChapterDrafts(asset: CreativeHubDraftAsset): Record<string, unknown>[] {
  const payload = asRecord(asset.normalizedPayload);
  if (!payload) {
    return [];
  }

  const chapters = asRecordArray(payload.chapters);
  if (chapters.length > 0) {
    return chapters;
  }

  return [payload];
}

function buildChapterInput(source: Record<string, unknown>, fallbackOrder: number): ChapterInput {
  const refinedText = readString(source, "refinedText");
  return {
    title: readString(source, "title") ?? `第${fallbackOrder}章`,
    order: readNumber(source, "order") ?? fallbackOrder,
    content: readString(source, "content") ?? refinedText ?? "",
    expectation: readString(source, "expectation") ?? readString(source, "summary") ?? undefined,
    taskSheet: readString(source, "taskSheet") ?? undefined,
    sceneCards: readString(source, "sceneCards") ?? undefined,
    mustAvoid: readString(source, "mustAvoid") ?? undefined,
  };
}

export class ApplyChapterPackageService {
  private readonly chapterService = new ChapterService();

  async apply(asset: CreativeHubDraftAsset): Promise<ApplyIntegrationRecordInput[]> {
    const targetNovelId = asset.targetNovelId?.trim();
    if (!targetNovelId) {
      throw new AppError("章节资产尚未绑定目标小说，无法正式写入。", 400);
    }

    const drafts = extractChapterDrafts(asset);
    if (drafts.length === 0) {
      throw new AppError("章节资产中没有可应用的章节内容。", 400);
    }

    const existingChapters = await this.chapterService.listChapters(targetNovelId);
    const existingById = new Map(existingChapters.map((item) => [item.id, item]));
    const maxExistingOrder = existingChapters.reduce((max, item) => Math.max(max, item.order), 0);

    const records: ApplyIntegrationRecordInput[] = [];
    let nextOrder = maxExistingOrder + 1;

    for (const [index, draft] of drafts.entries()) {
      const explicitChapterId = readString(draft, "chapterId") ?? (index === 0 ? asset.targetChapterId ?? null : null);
      const chapterInput = buildChapterInput(draft, nextOrder);
      const targetChapter = explicitChapterId ? existingById.get(explicitChapterId) : null;

      if (targetChapter) {
        const updated = await this.chapterService.updateChapter(targetNovelId, targetChapter.id, {
          title: chapterInput.title,
          content: chapterInput.content,
          order: chapterInput.order,
        });
        existingById.set(updated.id, updated);
        records.push({
          assetType: "chapter_package",
          targetType: "chapter",
          targetId: updated.id,
          action: "update",
          diffSummary: `已更新章节《${updated.title}》的正式内容。`,
          beforeSnapshot: targetChapter,
          afterSnapshot: updated,
        });
        nextOrder = Math.max(nextOrder, updated.order + 1);
        continue;
      }

      const created = await this.chapterService.createChapter(targetNovelId, {
        title: chapterInput.title,
        order: chapterInput.order,
        content: chapterInput.content,
      });
      existingById.set(created.id, created);
      records.push({
        assetType: "chapter_package",
        targetType: "chapter",
        targetId: created.id,
        action: "create",
        diffSummary: `已新增正式章节《${created.title}》。`,
        beforeSnapshot: null,
        afterSnapshot: created,
      });
      nextOrder = Math.max(nextOrder, created.order + 1);
    }

    return records;
  }
}

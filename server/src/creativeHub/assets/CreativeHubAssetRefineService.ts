import type { LLMProvider } from "@ai-novel/shared/types/llm";
import type { CreativeHubDraftAsset } from "@ai-novel/shared/types/creativeHubAssets";
import { prisma } from "../../db/prisma";
import { AppError } from "../../middleware/errorHandler";
import { runTextPrompt } from "../../prompting/core/promptRunner";
import { creativeHubAssetNormalizePrompt } from "../../prompting/prompts/creativeHub/assetRefine.prompts";
import { mapCreativeHubDraftAssetRow } from "../../Writing-Assistant/integration/AssetPackageMapper";

interface RefineDraftAssetInput {
  provider?: LLMProvider;
  model?: string;
  temperature?: number;
  maxTokens?: number;
}

function safeJsonStringify(value: unknown): string {
  try {
    return JSON.stringify(value ?? null, null, 2);
  } catch {
    return String(value);
  }
}

export class CreativeHubAssetRefineService {
  async refineDraftAsset(
    threadId: string,
    assetId: string,
    input: RefineDraftAssetInput = {},
  ): Promise<CreativeHubDraftAsset> {
    const asset = await prisma.creativeHubDraftAsset.findFirst({
      where: {
        id: assetId,
        threadId,
      },
      include: {
        sourcePackage: true,
      },
    });
    if (!asset) {
      throw new AppError("Creative Hub Draft Asset 不存在。", 404);
    }

    const thread = await prisma.creativeHubThread.findUnique({
      where: { id: threadId },
    });
    if (!thread) {
      throw new AppError("Creative Hub 线程不存在。", 404);
    }

    const targetNovelTitle = asset.targetNovelId
      ? (await prisma.novel.findUnique({
        where: { id: asset.targetNovelId },
        select: { title: true },
      }))?.title ?? null
      : null;

    const currentPayload = asset.normalizedPayloadJson
      ? JSON.parse(asset.normalizedPayloadJson) as Record<string, unknown> | null
      : null;

    await prisma.creativeHubDraftAsset.update({
      where: { id: asset.id },
      data: {
        status: "refining",
      },
    });

    const result = await runTextPrompt({
      asset: creativeHubAssetNormalizePrompt,
      promptInput: {
        assetType: asset.assetType,
        targetNovelTitle,
        currentBindingsSummary: [
          asset.targetNovelId ? `novel=${asset.targetNovelId}` : "",
          asset.targetWorldId ? `world=${asset.targetWorldId}` : "",
          asset.targetChapterId ? `chapter=${asset.targetChapterId}` : "",
        ].filter(Boolean).join(", "),
        payloadJson: safeJsonStringify(currentPayload),
      },
      options: {
        provider: input.provider,
        model: input.model,
        temperature: input.temperature,
        maxTokens: input.maxTokens,
      },
    });

    const updated = await prisma.creativeHubDraftAsset.update({
      where: { id: asset.id },
      data: {
        normalizedPayloadJson: JSON.stringify({
          ...(currentPayload ?? {}),
          refinedText: result.output.trim(),
          refinedAt: new Date().toISOString(),
          refinedFromStatus: asset.status,
        }),
        mergeNotes: "AI 已根据当前资产内容完成一次整理。",
        status: "refined",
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

    return mapCreativeHubDraftAssetRow(updated);
  }
}

export const creativeHubAssetRefineService = new CreativeHubAssetRefineService();

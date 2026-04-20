import type {
  WritingAssistantAssetPackage,
  WritingAssistantAssetPackagePayload,
  WritingAssistantAssetRecommendedBindings,
  WritingAssistantAssetType,
} from "@ai-novel/shared/types/Writing-Assistant/assetTransfer";
import type { CreativeHubApplyRecord, CreativeHubDraftAsset } from "@ai-novel/shared/types/creativeHubAssets";
import { normalizeAssetDraft } from "./assetSchemas";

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

function readString(source: Record<string, unknown> | null | undefined, key: string): string | null {
  const value = source?.[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function normalizeRecommendedBindings(
  value: Partial<WritingAssistantAssetRecommendedBindings> | null | undefined,
): WritingAssistantAssetRecommendedBindings {
  return {
    novelId: value?.novelId ?? null,
    chapterId: value?.chapterId ?? null,
    worldId: value?.worldId ?? null,
  };
}

export function inferRecommendedBindings(input: {
  runProjectId?: string | null;
  runInput?: Record<string, unknown> | null;
  stepInputSnapshot?: Record<string, unknown> | null;
  stepOutputSnapshot?: Record<string, unknown> | null;
}): WritingAssistantAssetRecommendedBindings {
  const sources = [
    input.stepOutputSnapshot,
    input.stepInputSnapshot,
    input.runInput,
  ];

  const novelId = sources.map((source) => readString(source, "novelId")).find(Boolean)
    ?? (input.runProjectId?.trim() ? input.runProjectId.trim() : null);
  const chapterId = sources.map((source) => readString(source, "chapterId")).find(Boolean) ?? null;
  const worldId = sources.map((source) => readString(source, "worldId")).find(Boolean) ?? null;

  return normalizeRecommendedBindings({
    novelId,
    chapterId,
    worldId,
  });
}

export function buildAssetPackagePayload(input: {
  assetType: WritingAssistantAssetType;
  outputSnapshot?: Record<string, unknown> | null;
  composedPrompt?: string | null;
  summary?: string | null;
  metadata?: Record<string, unknown> | null;
}): WritingAssistantAssetPackagePayload {
  return {
    rawOutputSnapshot: input.outputSnapshot ?? null,
    normalizedDraft: normalizeAssetDraft(input.assetType, input.outputSnapshot ?? null),
    composedPrompt: input.composedPrompt ?? null,
    summary: input.summary ?? null,
    metadata: input.metadata ?? null,
  };
}

export function defaultAssetPackageTitle(
  nodeName: string,
  assetType: WritingAssistantAssetType,
): string {
  const suffixByType: Record<WritingAssistantAssetType, string> = {
    world_package: "世界观包",
    character_package: "角色包",
    chapter_package: "章节包",
  };
  return `${nodeName} · ${suffixByType[assetType]}`;
}

export function mapWritingAssistantAssetPackageRow(row: {
  id: string;
  workflowRunId: string;
  workflowRunStepId: string;
  assetType: WritingAssistantAssetType;
  title: string;
  summary: string | null;
  payloadJson: string;
  recommendedBindingsJson: string | null;
  status: WritingAssistantAssetPackage["status"];
  sentThreadId: string | null;
  createdAt: Date;
  updatedAt: Date;
}): WritingAssistantAssetPackage {
  return {
    id: row.id,
    workflowRunId: row.workflowRunId,
    stepId: row.workflowRunStepId,
    assetType: row.assetType,
    title: row.title,
    summary: row.summary,
    payload: safeParseJson<WritingAssistantAssetPackagePayload>(row.payloadJson, {
      rawOutputSnapshot: null,
      normalizedDraft: null,
      composedPrompt: null,
      summary: null,
      metadata: null,
    }),
    recommendedBindings: normalizeRecommendedBindings(
      safeParseJson<WritingAssistantAssetRecommendedBindings | null>(row.recommendedBindingsJson, null),
    ),
    status: row.status,
    sentThreadId: row.sentThreadId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapCreativeHubDraftAssetRow(row: {
  id: string;
  threadId: string;
  sourcePackageId: string;
  assetType: WritingAssistantAssetType;
  title: string;
  summary: string | null;
  normalizedPayloadJson: string | null;
  mergeNotes: string | null;
  status: CreativeHubDraftAsset["status"];
  targetNovelId: string | null;
  targetWorldId: string | null;
  targetChapterId: string | null;
  createdAt: Date;
  updatedAt: Date;
  sourcePackage: {
    workflowRunId: string;
    workflowRunStepId: string;
  };
}): CreativeHubDraftAsset {
  return {
    id: row.id,
    threadId: row.threadId,
    sourcePackageId: row.sourcePackageId,
    sourceWorkflowRunId: row.sourcePackage.workflowRunId,
    sourceStepId: row.sourcePackage.workflowRunStepId,
    assetType: row.assetType,
    title: row.title,
    summary: row.summary,
    normalizedPayload: safeParseJson<Record<string, unknown> | null>(row.normalizedPayloadJson, null),
    mergeNotes: row.mergeNotes,
    status: row.status,
    targetNovelId: row.targetNovelId,
    targetWorldId: row.targetWorldId,
    targetChapterId: row.targetChapterId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapCreativeHubApplyRecordRow(row: {
  id: string;
  threadId: string;
  draftAssetId: string;
  assetType: WritingAssistantAssetType;
  targetType: string;
  targetId: string;
  action: string;
  diffSummary: string;
  createdBy: string | null;
  createdAt: Date;
}): CreativeHubApplyRecord {
  return {
    id: row.id,
    threadId: row.threadId,
    draftAssetId: row.draftAssetId,
    assetType: row.assetType,
    targetType: row.targetType as CreativeHubApplyRecord["targetType"],
    targetId: row.targetId,
    action: row.action as CreativeHubApplyRecord["action"],
    diffSummary: row.diffSummary,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
  };
}

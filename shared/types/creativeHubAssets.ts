import type { WritingAssistantAssetType } from "./Writing-Assistant/assetTransfer";

export const CREATIVE_HUB_DRAFT_ASSET_STATUSES = [
  "incoming",
  "ready_for_refinement",
  "refining",
  "refined",
  "approved_for_apply",
  "applied",
  "rejected",
] as const;

export type CreativeHubDraftAssetStatus = typeof CREATIVE_HUB_DRAFT_ASSET_STATUSES[number];

export type CreativeHubApplyTargetType = "novel" | "world" | "character" | "chapter";
export type CreativeHubApplyAction = "create" | "update";

export interface CreativeHubDraftAsset {
  id: string;
  threadId: string;
  sourcePackageId: string;
  sourceWorkflowRunId: string;
  sourceStepId: string;
  assetType: WritingAssistantAssetType;
  title: string;
  summary?: string | null;
  normalizedPayload: Record<string, unknown> | null;
  mergeNotes?: string | null;
  status: CreativeHubDraftAssetStatus;
  targetNovelId?: string | null;
  targetWorldId?: string | null;
  targetChapterId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreativeHubApplyTarget {
  targetType: CreativeHubApplyTargetType;
  targetId: string;
}

export interface CreativeHubApplyRecord {
  id: string;
  threadId: string;
  draftAssetId: string;
  assetType: WritingAssistantAssetType;
  targetType: CreativeHubApplyTargetType;
  targetId: string;
  action: CreativeHubApplyAction;
  diffSummary: string;
  createdBy?: string | null;
  createdAt: string;
}

export interface ApplyDraftAssetRequest {
  targetNovelId?: string | null;
  targetWorldId?: string | null;
  targetChapterId?: string | null;
}

export interface RefineDraftAssetRequest {
  provider?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface CreativeHubApplyResult {
  draftAsset: CreativeHubDraftAsset;
  applyRecords: CreativeHubApplyRecord[];
}

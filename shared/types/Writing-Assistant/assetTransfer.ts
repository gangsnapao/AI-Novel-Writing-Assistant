import type { CreativeHubResourceBinding } from "../creativeHub";

export const WRITING_ASSISTANT_ASSET_TYPES = [
  "world_package",
  "character_package",
  "chapter_package",
] as const;

export type WritingAssistantAssetType = typeof WRITING_ASSISTANT_ASSET_TYPES[number];

export const WRITING_ASSISTANT_ASSET_PACKAGE_STATUSES = [
  "draft",
  "sent_to_hub",
  "in_refinement",
  "approved_for_apply",
  "applied",
  "rejected",
] as const;

export type WritingAssistantAssetPackageStatus =
  typeof WRITING_ASSISTANT_ASSET_PACKAGE_STATUSES[number];

export interface WritingAssistantAssetRecommendedBindings {
  novelId?: string | null;
  chapterId?: string | null;
  worldId?: string | null;
}

export interface WritingAssistantAssetPackagePayload {
  rawOutputSnapshot?: Record<string, unknown> | null;
  normalizedDraft?: Record<string, unknown> | null;
  composedPrompt?: string | null;
  summary?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface WritingAssistantAssetPackage {
  id: string;
  workflowRunId: string;
  stepId: string;
  assetType: WritingAssistantAssetType;
  title: string;
  summary?: string | null;
  payload: WritingAssistantAssetPackagePayload;
  recommendedBindings: WritingAssistantAssetRecommendedBindings;
  status: WritingAssistantAssetPackageStatus;
  sentThreadId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAssetPackageRequest {
  assetType: WritingAssistantAssetType;
  title?: string;
  summary?: string;
}

export interface SendAssetPackageToHubRequest {
  threadId?: string;
  createThreadTitle?: string;
  resourceBindings?: CreativeHubResourceBinding;
}

import type { ReviewRecord } from "./review";
import type { WritingAssistantAssetPackage } from "./assetTransfer";

export const WORKFLOW_TEMPLATE_SCOPES = ["system", "user"] as const;
export type WorkflowTemplateScope = typeof WORKFLOW_TEMPLATE_SCOPES[number];

export const WORKFLOW_TEMPLATE_STATUSES = ["draft", "published"] as const;
export type WorkflowTemplateStatus = typeof WORKFLOW_TEMPLATE_STATUSES[number];

export const WORKFLOW_NODE_TYPES = ["llm_task", "review_gate", "multi_agent_task"] as const;
export type WorkflowNodeType = typeof WORKFLOW_NODE_TYPES[number];

export const WORKFLOW_EDGE_CONDITIONS = ["success", "approved", "rejected", "failed", "always"] as const;
export type WorkflowEdgeCondition = typeof WORKFLOW_EDGE_CONDITIONS[number];

export const WORKFLOW_REVIEW_POLICIES = ["none", "optional", "required", "on_fail"] as const;
export type WorkflowReviewPolicy = typeof WORKFLOW_REVIEW_POLICIES[number];

export const WORKFLOW_INPUT_POLICIES = [
  "project_brief_only",
  "idea_plus_project_context",
  "world_plus_story_frame",
  "full_project_context",
  "chapter_context_only",
] as const;
export type WorkflowInputPolicy = typeof WORKFLOW_INPUT_POLICIES[number];

export const WORKFLOW_RUN_STATUSES = [
  "pending",
  "running",
  "waiting_review",
  "failed",
  "completed",
  "cancelled",
] as const;
export type WorkflowRunStatus = typeof WORKFLOW_RUN_STATUSES[number];

export const WORKFLOW_STEP_STATUSES = [
  "pending",
  "running",
  "waiting_review",
  "failed",
  "completed",
  "cancelled",
  "skipped",
] as const;
export type WorkflowStepStatus = typeof WORKFLOW_STEP_STATUSES[number];

export interface WorkflowNodeDefinition {
  id: string;
  name: string;
  type: WorkflowNodeType;
  description?: string | null;
  agentId?: string | null;
  promptBindingId?: string | null;
  promptAssetKey?: string | null;
  inputPolicy: WorkflowInputPolicy;
  reviewPolicy: WorkflowReviewPolicy;
  metadata?: Record<string, unknown>;
}

export interface WorkflowEdgeDefinition {
  id: string;
  source: string;
  target: string;
  condition: WorkflowEdgeCondition;
}

export interface WorkflowDefinition {
  name: string;
  description?: string | null;
  entryNodeId: string;
  exitNodeIds?: string[];
  tags?: string[];
  metadata?: Record<string, unknown>;
  nodes: WorkflowNodeDefinition[];
  edges: WorkflowEdgeDefinition[];
}

export interface WorkflowTemplateSummary {
  id: string;
  key: string;
  name: string;
  description?: string | null;
  scope: WorkflowTemplateScope;
  status: WorkflowTemplateStatus;
  isSystem: boolean;
  latestVersion?: number | null;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowTemplate extends WorkflowTemplateSummary {
  draftDefinition?: WorkflowDefinition | null;
  publishedDefinition?: WorkflowDefinition | null;
}

export interface WorkflowVersion {
  id: string;
  templateId: string;
  version: number;
  definition: WorkflowDefinition;
  createdAt: string;
}

export interface WorkflowRunStep {
  id: string;
  runId: string;
  seq: number;
  nodeId: string;
  nodeName: string;
  nodeType: WorkflowNodeType;
  status: WorkflowStepStatus;
  agentProfileId?: string | null;
  promptBindingId?: string | null;
  inputPolicy?: WorkflowInputPolicy | null;
  reviewPolicy?: WorkflowReviewPolicy | null;
  inputSnapshot?: Record<string, unknown> | null;
  outputSnapshot?: Record<string, unknown> | null;
  composedPrompt?: string | null;
  composedPromptMeta?: Record<string, unknown> | null;
  provider?: string | null;
  model?: string | null;
  summary?: string | null;
  issues?: string[];
  error?: string | null;
  retryCount: number;
  startedAt?: string | null;
  finishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowRun {
  id: string;
  templateId: string;
  workflowVersionId?: string | null;
  status: WorkflowRunStatus;
  templateName: string;
  currentNodeId?: string | null;
  projectId?: string | null;
  runtimePromptOverride?: string | null;
  input?: Record<string, unknown> | null;
  output?: Record<string, unknown> | null;
  timeline?: Array<Record<string, unknown>>;
  error?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowSavedResult {
  id: string;
  runId: string;
  stepId: string;
  stepSeq: number;
  stepNodeId: string;
  stepNodeName: string;
  agentProfileId?: string | null;
  title: string;
  note?: string | null;
  summary?: string | null;
  outputSnapshot?: Record<string, unknown> | null;
  composedPrompt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowRunDetail {
  run: WorkflowRun;
  steps: WorkflowRunStep[];
  reviews: ReviewRecord[];
  savedResults: WorkflowSavedResult[];
  assetPackages: WritingAssistantAssetPackage[];
}

export interface CreateWorkflowTemplateRequest {
  key: string;
  name: string;
  description?: string;
  tags?: string[];
  definition: WorkflowDefinition;
}

export interface UpdateWorkflowTemplateRequest {
  name?: string;
  description?: string | null;
  tags?: string[];
  definition: WorkflowDefinition;
}

export interface PublishWorkflowTemplateRequest {
  note?: string;
}

export interface WorkflowTemplateListResponse {
  items: WorkflowTemplateSummary[];
}

export interface CreateWorkflowRunRequest {
  templateId: string;
  versionId?: string;
  projectId?: string;
  input?: Record<string, unknown>;
  runtimePromptOverride?: string;
}

export interface ResumeWorkflowRunRequest {
  note?: string;
}

export interface CancelWorkflowRunRequest {
  reason?: string;
}

export interface RetryWorkflowStepRequest {
  note?: string;
}

export interface SaveWorkflowStepResultRequest {
  title?: string;
  note?: string;
}

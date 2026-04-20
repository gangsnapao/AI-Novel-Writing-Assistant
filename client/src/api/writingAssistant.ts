import type { ApiResponse } from "@ai-novel/shared/types/api";
import type {
  AgentProfile,
  CreateAgentProfileRequest,
  UpdateAgentProfileRequest,
} from "@ai-novel/shared/types/agent";
import type {
  ApproveReviewRequest,
  RejectReviewRequest,
} from "@ai-novel/shared/types/Writing-Assistant/review";
import type {
  BindPromptTemplateRequest,
  ComposedPromptPreview,
  CreatePromptTemplateRequest,
  PromptBinding,
  PromptTemplate,
  UpdatePromptBindingRequest,
  UpdatePromptTemplateRequest,
} from "@ai-novel/shared/types/Writing-Assistant/prompting";
import type {
  CreateWorkflowRunRequest,
  CreateWorkflowTemplateRequest,
  PublishWorkflowTemplateRequest,
  RetryWorkflowStepRequest,
  SaveWorkflowStepResultRequest,
  UpdateWorkflowTemplateRequest,
  WorkflowRunDetail,
  WorkflowTemplate,
  WorkflowTemplateSummary,
} from "@ai-novel/shared/types/Writing-Assistant/workflow";
import type {
  CreateAssetPackageRequest,
  SendAssetPackageToHubRequest,
  WritingAssistantAssetPackage,
} from "@ai-novel/shared/types/Writing-Assistant/assetTransfer";
import type { CreativeHubDraftAsset } from "@ai-novel/shared/types/creativeHubAssets";
import type { CreativeHubThread } from "@ai-novel/shared/types/creativeHub";
import { apiClient } from "./client";

export async function listWritingAssistantWorkflows() {
  const { data } = await apiClient.get<ApiResponse<WorkflowTemplateSummary[]>>("/workflows/templates");
  return data;
}

export async function getWritingAssistantWorkflow(id: string) {
  const { data } = await apiClient.get<ApiResponse<WorkflowTemplate>>(`/workflows/templates/${id}`);
  return data;
}

export async function createWritingAssistantWorkflow(payload: CreateWorkflowTemplateRequest) {
  const { data } = await apiClient.post<ApiResponse<WorkflowTemplate>>("/workflows/templates", payload);
  return data;
}

export async function updateWritingAssistantWorkflow(id: string, payload: UpdateWorkflowTemplateRequest) {
  const { data } = await apiClient.put<ApiResponse<WorkflowTemplate>>(`/workflows/templates/${id}`, payload);
  return data;
}

export async function publishWritingAssistantWorkflow(id: string, payload: PublishWorkflowTemplateRequest = {}) {
  const { data } = await apiClient.post<ApiResponse<WorkflowTemplate>>(`/workflows/templates/${id}/publish`, payload);
  return data;
}

export async function createWritingAssistantRun(payload: CreateWorkflowRunRequest) {
  const { data } = await apiClient.post<ApiResponse<WorkflowRunDetail>>("/workflows/runs", payload);
  return data;
}

export async function getWritingAssistantRun(id: string) {
  const { data } = await apiClient.get<ApiResponse<WorkflowRunDetail>>(`/workflows/runs/${id}`);
  return data;
}

export async function resumeWritingAssistantRun(id: string, note?: string) {
  const { data } = await apiClient.post<ApiResponse<WorkflowRunDetail>>(`/workflows/runs/${id}/resume`, { note });
  return data;
}

export async function cancelWritingAssistantRun(id: string, reason?: string) {
  const { data } = await apiClient.post<ApiResponse<WorkflowRunDetail>>(`/workflows/runs/${id}/cancel`, { reason });
  return data;
}

export async function retryWritingAssistantStep(id: string, stepId: string, payload: RetryWorkflowStepRequest = {}) {
  const { data } = await apiClient.post<ApiResponse<WorkflowRunDetail>>(`/workflows/runs/${id}/steps/${stepId}/retry`, payload);
  return data;
}

export async function saveWritingAssistantStepResult(id: string, stepId: string, payload: SaveWorkflowStepResultRequest = {}) {
  const { data } = await apiClient.post<ApiResponse<WorkflowRunDetail>>(`/workflows/runs/${id}/steps/${stepId}/saved-results`, payload);
  return data;
}

export async function exportWritingAssistantStepAsset(
  id: string,
  stepId: string,
  payload: CreateAssetPackageRequest,
) {
  const { data } = await apiClient.post<ApiResponse<WritingAssistantAssetPackage>>(
    `/workflows/runs/${id}/steps/${stepId}/export`,
    payload,
  );
  return data;
}

export async function getWritingAssistantAssetPackage(id: string) {
  const { data } = await apiClient.get<ApiResponse<WritingAssistantAssetPackage>>(`/workflows/asset-packages/${id}`);
  return data;
}

export async function sendWritingAssistantAssetPackageToHub(
  id: string,
  payload: SendAssetPackageToHubRequest,
) {
  const { data } = await apiClient.post<ApiResponse<{
    package: WritingAssistantAssetPackage;
    thread: CreativeHubThread;
    draftAsset: CreativeHubDraftAsset;
  }>>(`/workflows/asset-packages/${id}/send-to-hub`, payload);
  return data;
}

export async function deleteWritingAssistantSavedResult(savedResultId: string) {
  const { data } = await apiClient.delete<ApiResponse<WorkflowRunDetail>>(`/workflows/saved-results/${savedResultId}`);
  return data;
}

export async function approveWritingAssistantStep(id: string, stepId: string, payload: ApproveReviewRequest) {
  const { data } = await apiClient.post<ApiResponse<WorkflowRunDetail>>(`/workflows/runs/${id}/steps/${stepId}/approve`, payload);
  return data;
}

export async function rejectWritingAssistantStep(id: string, stepId: string, payload: RejectReviewRequest) {
  const { data } = await apiClient.post<ApiResponse<WorkflowRunDetail>>(`/workflows/runs/${id}/steps/${stepId}/reject`, payload);
  return data;
}

export async function listWritingAssistantAgents() {
  const { data } = await apiClient.get<ApiResponse<AgentProfile[]>>("/agents");
  return data;
}

export async function createWritingAssistantAgent(payload: CreateAgentProfileRequest) {
  const { data } = await apiClient.post<ApiResponse<AgentProfile>>("/agents", payload);
  return data;
}

export async function updateWritingAssistantAgent(id: string, payload: UpdateAgentProfileRequest) {
  const { data } = await apiClient.put<ApiResponse<AgentProfile>>(`/agents/${id}`, payload);
  return data;
}

export async function listWritingAssistantPrompts() {
  const { data } = await apiClient.get<ApiResponse<PromptTemplate[]>>("/prompts");
  return data;
}

export async function createWritingAssistantPrompt(
  payload: CreatePromptTemplateRequest,
  options?: { silentErrorStatuses?: number[] },
) {
  const { data } = await apiClient.post<ApiResponse<PromptTemplate>>("/prompts", payload, {
    silentErrorStatuses: options?.silentErrorStatuses,
  });
  return data;
}

export async function updateWritingAssistantPrompt(id: string, payload: UpdatePromptTemplateRequest) {
  const { data } = await apiClient.put<ApiResponse<PromptTemplate>>(`/prompts/${id}`, payload);
  return data;
}

export async function bindWritingAssistantPrompt(id: string, payload: BindPromptTemplateRequest) {
  const { data } = await apiClient.post<ApiResponse<PromptBinding>>(`/prompts/${id}/bind`, payload);
  return data;
}

export async function listWritingAssistantPromptBindings(promptId: string) {
  const { data } = await apiClient.get<ApiResponse<PromptBinding[]>>(`/prompts/${promptId}/bindings`);
  return data;
}

export async function updateWritingAssistantPromptBinding(bindingId: string, payload: UpdatePromptBindingRequest) {
  const { data } = await apiClient.put<ApiResponse<PromptBinding>>(`/prompts/bindings/${bindingId}`, payload);
  return data;
}

export async function previewWritingAssistantPrompt(payload: {
  workflowName?: string;
  nodeName?: string;
  executionPromptAssetKey?: string;
  agentId?: string;
  workflowNodeId?: string;
  projectId?: string;
  runtimeOverride?: string;
}) {
  const { data } = await apiClient.post<ApiResponse<ComposedPromptPreview>>("/prompts/compose-preview", payload);
  return data;
}

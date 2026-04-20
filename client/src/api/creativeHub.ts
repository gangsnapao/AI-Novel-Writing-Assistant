import type { ApiResponse, CreativeHubStreamFrame } from "@ai-novel/shared/types/api";
import type {
  CreativeHubMessage,
  CreativeHubResourceBinding,
  CreativeHubThread,
  CreativeHubThreadHistoryItem,
  CreativeHubThreadState,
} from "@ai-novel/shared/types/creativeHub";
import type {
  ApplyDraftAssetRequest,
  CreativeHubApplyRecord,
  CreativeHubApplyResult,
  CreativeHubDraftAsset,
} from "@ai-novel/shared/types/creativeHubAssets";
import { API_BASE_URL } from "@/lib/constants";
import { apiClient } from "./client";

function ensureThreadId(threadId: string): string {
  const normalized = threadId.trim();
  if (!normalized) {
    throw new Error("创作中枢线程不存在，请先创建线程。");
  }
  return normalized;
}

export async function listCreativeHubThreads(): Promise<ApiResponse<CreativeHubThread[]>> {
  const { data } = await apiClient.get<ApiResponse<CreativeHubThread[]>>("/creative-hub/threads");
  return data;
}

export async function createCreativeHubThread(payload?: {
  title?: string;
  resourceBindings?: CreativeHubResourceBinding;
}): Promise<ApiResponse<CreativeHubThread>> {
  const { data } = await apiClient.post<ApiResponse<CreativeHubThread>>("/creative-hub/threads", payload ?? {});
  return data;
}

export async function updateCreativeHubThread(threadId: string, payload: {
  title?: string;
  archived?: boolean;
  resourceBindings?: CreativeHubResourceBinding;
}): Promise<ApiResponse<CreativeHubThread>> {
  const resolvedThreadId = ensureThreadId(threadId);
  const { data } = await apiClient.patch<ApiResponse<CreativeHubThread>>(`/creative-hub/threads/${resolvedThreadId}`, payload);
  return data;
}

export async function deleteCreativeHubThread(threadId: string): Promise<ApiResponse<null>> {
  const resolvedThreadId = ensureThreadId(threadId);
  const { data } = await apiClient.delete<ApiResponse<null>>(`/creative-hub/threads/${resolvedThreadId}`);
  return data;
}

export async function getCreativeHubThreadState(threadId: string): Promise<ApiResponse<CreativeHubThreadState>> {
  const resolvedThreadId = ensureThreadId(threadId);
  const { data } = await apiClient.get<ApiResponse<CreativeHubThreadState>>(`/creative-hub/threads/${resolvedThreadId}/state`);
  return data;
}

export async function getCreativeHubThreadHistory(threadId: string): Promise<ApiResponse<CreativeHubThreadHistoryItem[]>> {
  const resolvedThreadId = ensureThreadId(threadId);
  const { data } = await apiClient.get<ApiResponse<CreativeHubThreadHistoryItem[]>>(`/creative-hub/threads/${resolvedThreadId}/history`);
  return data;
}

export async function getCreativeHubThreadAssets(threadId: string): Promise<ApiResponse<CreativeHubDraftAsset[]>> {
  const resolvedThreadId = ensureThreadId(threadId);
  const { data } = await apiClient.get<ApiResponse<CreativeHubDraftAsset[]>>(`/creative-hub/threads/${resolvedThreadId}/assets`);
  return data;
}

export async function getCreativeHubApplyRecords(threadId: string): Promise<ApiResponse<CreativeHubApplyRecord[]>> {
  const resolvedThreadId = ensureThreadId(threadId);
  const { data } = await apiClient.get<ApiResponse<CreativeHubApplyRecord[]>>(
    `/creative-hub/threads/${resolvedThreadId}/apply-records`,
  );
  return data;
}

export async function createCreativeHubDraftAsset(
  threadId: string,
  payload: { sourcePackageId: string },
): Promise<ApiResponse<CreativeHubDraftAsset>> {
  const resolvedThreadId = ensureThreadId(threadId);
  const { data } = await apiClient.post<ApiResponse<CreativeHubDraftAsset>>(
    `/creative-hub/threads/${resolvedThreadId}/assets`,
    payload,
  );
  return data;
}

export async function refineCreativeHubDraftAsset(
  threadId: string,
  assetId: string,
  payload?: {
    provider?: string;
    model?: string;
    temperature?: number;
    maxTokens?: number;
  },
): Promise<ApiResponse<CreativeHubDraftAsset>> {
  const resolvedThreadId = ensureThreadId(threadId);
  const { data } = await apiClient.post<ApiResponse<CreativeHubDraftAsset>>(
    `/creative-hub/threads/${resolvedThreadId}/assets/${assetId}/refine`,
    payload ?? {},
  );
  return data;
}

export async function applyCreativeHubDraftAsset(
  threadId: string,
  assetId: string,
  payload?: ApplyDraftAssetRequest,
): Promise<ApiResponse<CreativeHubApplyResult>> {
  const resolvedThreadId = ensureThreadId(threadId);
  const { data } = await apiClient.post<ApiResponse<CreativeHubApplyResult>>(
    `/creative-hub/threads/${resolvedThreadId}/assets/${assetId}/apply`,
    payload ?? {},
  );
  return data;
}

export async function generateCreativeHubThreadTitle(threadId: string): Promise<ApiResponse<{ title: string }>> {
  const resolvedThreadId = ensureThreadId(threadId);
  const { data } = await apiClient.post<ApiResponse<{ title: string }>>(`/creative-hub/threads/${resolvedThreadId}/generate-title`);
  return data;
}

export async function resolveCreativeHubInterrupt(
  threadId: string,
  interruptId: string,
  payload: { action: "approve" | "reject"; note?: string },
): Promise<ApiResponse<CreativeHubThreadState>> {
  const resolvedThreadId = ensureThreadId(threadId);
  const { data } = await apiClient.post<ApiResponse<CreativeHubThreadState>>(
    `/creative-hub/threads/${resolvedThreadId}/interrupts/${interruptId}`,
    payload,
  );
  return data;
}

export async function* streamCreativeHubRun(
  threadId: string,
  payload: {
    messages: CreativeHubMessage[];
    checkpointId?: string | null;
    resourceBindings?: CreativeHubResourceBinding;
    provider?: string;
    model?: string;
    temperature?: number;
    maxTokens?: number;
  },
  abortSignal?: AbortSignal,
): AsyncGenerator<CreativeHubStreamFrame> {
  const resolvedThreadId = ensureThreadId(threadId);
  const requestBody = {
    messages: payload.messages,
    ...(payload.checkpointId ? { checkpointId: payload.checkpointId } : {}),
    ...(payload.resourceBindings ? { resourceBindings: payload.resourceBindings } : {}),
    ...(payload.provider ? { provider: payload.provider } : {}),
    ...(payload.model ? { model: payload.model } : {}),
    ...(payload.temperature !== undefined ? { temperature: payload.temperature } : {}),
    ...(payload.maxTokens !== undefined ? { maxTokens: payload.maxTokens } : {}),
  };
  const response = await fetch(`${API_BASE_URL}/creative-hub/threads/${resolvedThreadId}/runs/stream`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(requestBody),
    signal: abortSignal,
  });

  if (!response.ok || !response.body) {
    throw new Error(`创作中枢请求失败，状态码 ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";

    for (const rawFrame of frames) {
      const payloadLine = rawFrame
        .split("\n")
        .find((line) => line.startsWith("data:"));
      if (!payloadLine) {
        continue;
      }
      const rawData = payloadLine.replace("data:", "").trim();
      if (!rawData) {
        continue;
      }
      yield JSON.parse(rawData) as CreativeHubStreamFrame;
    }
  }
}

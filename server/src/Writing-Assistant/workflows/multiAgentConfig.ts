import type { MultiAgentTaskConfig } from "@ai-novel/shared/types/Writing-Assistant/multiAgent";

const REFERENCE_ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._:@/-]*$/;

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

export function parseMultiAgentTaskConfig(metadata: Record<string, unknown> | null | undefined): MultiAgentTaskConfig | null {
  if (!metadata || typeof metadata !== "object") {
    return null;
  }
  const raw = "multiAgentConfig" in metadata && metadata.multiAgentConfig && typeof metadata.multiAgentConfig === "object"
    ? metadata.multiAgentConfig as Record<string, unknown>
    : null;
  if (!raw) {
    return null;
  }
  return {
    mode: raw.mode === "sequential" || raw.mode === "parallel_review" ? raw.mode : "sequential",
    primaryAgentId: typeof raw.primaryAgentId === "string" ? raw.primaryAgentId.trim() || null : null,
    sequentialAgentIds: normalizeStringArray(raw.sequentialAgentIds),
    reviewerAgentIds: normalizeStringArray(raw.reviewerAgentIds),
    aggregatorAgentId: typeof raw.aggregatorAgentId === "string" ? raw.aggregatorAgentId.trim() || null : null,
    draftPromptAssetKey: typeof raw.draftPromptAssetKey === "string" ? raw.draftPromptAssetKey.trim() || null : null,
    reviewPromptAssetKey: typeof raw.reviewPromptAssetKey === "string" ? raw.reviewPromptAssetKey.trim() || null : null,
    aggregatePromptAssetKey: typeof raw.aggregatePromptAssetKey === "string" ? raw.aggregatePromptAssetKey.trim() || null : null,
  };
}

function isReferenceId(value: string | null | undefined): boolean {
  return Boolean(value?.trim()) && REFERENCE_ID_REGEX.test(value ?? "");
}

export function validateMultiAgentTaskConfig(config: MultiAgentTaskConfig | null): string[] {
  if (!config) {
    return ["multi_agent_task 节点必须提供 metadata.multiAgentConfig。"];
  }

  const errors: string[] = [];

  if (config.mode === "sequential") {
    if ((config.sequentialAgentIds ?? []).length < 2) {
      errors.push("sequential 模式至少需要 2 个 sequentialAgentIds。");
    }
  }

  if (config.mode === "parallel_review") {
    if (!isReferenceId(config.primaryAgentId ?? null)) {
      errors.push("parallel_review 模式必须提供合法的 primaryAgentId。");
    }
    if ((config.reviewerAgentIds ?? []).length < 1) {
      errors.push("parallel_review 模式至少需要 1 个 reviewerAgentIds。");
    }
  }

  for (const agentId of config.sequentialAgentIds ?? []) {
    if (!isReferenceId(agentId)) {
      errors.push(`非法 sequential agentId：${agentId}`);
    }
  }
  for (const agentId of config.reviewerAgentIds ?? []) {
    if (!isReferenceId(agentId)) {
      errors.push(`非法 reviewer agentId：${agentId}`);
    }
  }
  if (config.primaryAgentId && !isReferenceId(config.primaryAgentId)) {
    errors.push(`非法 primaryAgentId：${config.primaryAgentId}`);
  }
  if (config.aggregatorAgentId && !isReferenceId(config.aggregatorAgentId)) {
    errors.push(`非法 aggregatorAgentId：${config.aggregatorAgentId}`);
  }

  return errors;
}

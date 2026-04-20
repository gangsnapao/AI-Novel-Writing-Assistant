export const MULTI_AGENT_MODES = ["sequential", "parallel_review"] as const;
export type MultiAgentMode = typeof MULTI_AGENT_MODES[number];

export const MULTI_AGENT_RUN_PHASES = ["sequential", "primary", "review", "aggregate"] as const;
export type MultiAgentRunPhase = typeof MULTI_AGENT_RUN_PHASES[number];

export const MULTI_AGENT_ISSUE_SEVERITIES = ["low", "medium", "high", "critical"] as const;
export type MultiAgentIssueSeverity = typeof MULTI_AGENT_ISSUE_SEVERITIES[number];

export interface MultiAgentTaskConfig {
  mode: MultiAgentMode;
  primaryAgentId?: string | null;
  sequentialAgentIds?: string[];
  reviewerAgentIds?: string[];
  aggregatorAgentId?: string | null;
  draftPromptAssetKey?: string | null;
  reviewPromptAssetKey?: string | null;
  aggregatePromptAssetKey?: string | null;
}

export interface MultiAgentIssue {
  severity: MultiAgentIssueSeverity;
  category: string;
  title: string;
  detail: string;
  suggestedAction: string;
  reviewerAgentId?: string | null;
}

export interface MultiAgentRunRecord {
  phase: MultiAgentRunPhase;
  agentId: string;
  agentName: string;
  summary: string;
  output: Record<string, unknown>;
  composedPrompt: string;
  composedPromptMeta: Record<string, unknown>;
  provider?: string | null;
  model?: string | null;
}

export interface SequentialMultiAgentStepOutput {
  mode: "sequential";
  agentRuns: MultiAgentRunRecord[];
  finalResult: Record<string, unknown>;
}

export interface ParallelReviewMultiAgentStepOutput {
  mode: "parallel_review";
  primaryResult: MultiAgentRunRecord;
  reviewerResults: MultiAgentRunRecord[];
  aggregateResult: MultiAgentRunRecord;
}

export type MultiAgentStepOutput = SequentialMultiAgentStepOutput | ParallelReviewMultiAgentStepOutput;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isMultiAgentRunRecord(value: unknown): value is MultiAgentRunRecord {
  if (!isRecord(value)) {
    return false;
  }
  return typeof value.phase === "string"
    && MULTI_AGENT_RUN_PHASES.includes(value.phase as MultiAgentRunPhase)
    && typeof value.agentId === "string"
    && typeof value.agentName === "string"
    && typeof value.summary === "string"
    && isRecord(value.output)
    && typeof value.composedPrompt === "string"
    && isRecord(value.composedPromptMeta);
}

export function isMultiAgentStepOutput(value: unknown): value is MultiAgentStepOutput {
  if (!isRecord(value) || typeof value.mode !== "string") {
    return false;
  }

  if (value.mode === "sequential") {
    return Array.isArray(value.agentRuns)
      && value.agentRuns.every(isMultiAgentRunRecord)
      && isRecord(value.finalResult);
  }

  if (value.mode === "parallel_review") {
    return isMultiAgentRunRecord(value.primaryResult)
      && Array.isArray(value.reviewerResults)
      && value.reviewerResults.every(isMultiAgentRunRecord)
      && isMultiAgentRunRecord(value.aggregateResult);
  }

  return false;
}

import type { ReviewIssue } from "@ai-novel/shared/types/novel";

export interface ChapterExecutionStrategy {
  runMode: "fast" | "polish";
  wordSize: "short" | "medium" | "long";
  conflictLevel: number;
  pace: "slow" | "balanced" | "fast";
  aiFreedom: "low" | "medium" | "high";
  forceTargetWordCount: boolean;
  customTargetWordCount: number;
  useCustomTargetWordCount: boolean;
}

function normalizePositiveInteger(value: number): number | null {
  if (!Number.isFinite(value)) {
    return null;
  }
  const normalized = Math.round(value);
  return normalized > 0 ? normalized : null;
}

export function resolveStrategySuggestedWordCount(strategy: ChapterExecutionStrategy): number {
  const customTarget = normalizePositiveInteger(strategy.customTargetWordCount);
  if (strategy.useCustomTargetWordCount && customTarget != null) {
    return customTarget;
  }
  if (strategy.wordSize === "short") {
    return 1500;
  }
  if (strategy.wordSize === "long") {
    return 3500;
  }
  return 2500;
}

export function resolveTargetWordCount(strategy: ChapterExecutionStrategy): number {
  return resolveStrategySuggestedWordCount(strategy);
}

export function resolveForcedTargetWordCount(strategy: ChapterExecutionStrategy): number | null {
  if (!strategy.forceTargetWordCount) {
    return null;
  }
  return normalizePositiveInteger(resolveStrategySuggestedWordCount(strategy));
}

export function buildRepairIssue(category: ReviewIssue["category"], fixSuggestion: string, evidence: string): ReviewIssue {
  return {
    severity: "medium",
    category,
    evidence,
    fixSuggestion,
  };
}

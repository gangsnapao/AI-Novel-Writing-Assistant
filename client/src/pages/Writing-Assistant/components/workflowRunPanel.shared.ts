import type { ReviewRecord, ReviewRetryStrategy } from "@ai-novel/shared/types/Writing-Assistant/review";
import type { WorkflowRun, WorkflowRunStep } from "@ai-novel/shared/types/Writing-Assistant/workflow";

export interface StepActionState {
  reviewer: string;
  note: string;
  retryStrategy: ReviewRetryStrategy;
  resultTitle: string;
}

export function formatTime(value?: string | null): string {
  if (!value) {
    return "未记录";
  }
  return new Date(value).toLocaleString("zh-CN", { hour12: false });
}

export function formatJson(value: unknown): string {
  return JSON.stringify(value ?? null, null, 2);
}

export function getStepActionValue(
  state: Record<string, StepActionState>,
  stepId: string,
): StepActionState {
  return state[stepId] ?? {
    reviewer: "",
    note: "",
    retryStrategy: "retry_current_step",
    resultTitle: "",
  };
}

export function badgeVariantForStatus(status: WorkflowRunStep["status"]) {
  if (status === "failed") {
    return "destructive" as const;
  }
  if (status === "completed") {
    return "secondary" as const;
  }
  return "outline" as const;
}

export function reviewBadgeVariant(status: ReviewRecord["status"]) {
  if (status === "approved") {
    return "secondary" as const;
  }
  if (status === "rejected") {
    return "destructive" as const;
  }
  return "outline" as const;
}

export function stepStatusLabel(status: WorkflowRunStep["status"]): string {
  switch (status) {
    case "pending":
      return "待执行";
    case "running":
      return "执行中";
    case "waiting_review":
      return "待审核";
    case "failed":
      return "失败";
    case "completed":
      return "已完成";
    case "cancelled":
      return "已取消";
    default:
      return status;
  }
}

export function runStatusLabel(status: WorkflowRun["status"]): string {
  switch (status) {
    case "pending":
      return "待执行";
    case "running":
      return "执行中";
    case "waiting_review":
      return "待审核";
    case "failed":
      return "失败";
    case "completed":
      return "已完成";
    case "cancelled":
      return "已取消";
    default:
      return status;
  }
}

export function reviewStatusLabel(status: ReviewRecord["status"]): string {
  switch (status) {
    case "pending":
      return "待处理";
    case "approved":
      return "已通过";
    case "rejected":
      return "已驳回";
    default:
      return status;
  }
}

export function reviewPolicyLabel(policy: ReviewRecord["policy"] | NonNullable<WorkflowRunStep["reviewPolicy"]>): string {
  switch (policy) {
    case "none":
      return "无需审核";
    case "optional":
      return "可选审核";
    case "required":
      return "必须审核";
    case "on_fail":
      return "失败时审核";
    default:
      return policy;
  }
}

export function retryStrategyLabel(strategy: ReviewRetryStrategy): string {
  switch (strategy) {
    case "retry_current_step":
      return "重跑当前步骤";
    case "cancel_run":
      return "结束本次运行";
    default:
      return strategy;
  }
}

export function summarizeTimelineEvent(entry: Record<string, unknown>): string {
  const event = typeof entry.event === "string" ? entry.event : "unknown";
  switch (event) {
    case "run_created":
      return "运行已创建";
    case "step_finished":
      return `步骤完成：${String(entry.nodeId ?? "未记录")}`;
    case "review_approved":
      return `审核通过：${String(entry.stepId ?? "未记录")}`;
    case "review_rejected":
      return `审核驳回：${String(entry.stepId ?? "未记录")}`;
    case "run_cancelled":
      return "运行已取消";
    case "step_retry_requested":
      return `步骤重跑：${String(entry.stepId ?? "未记录")}`;
    case "saved_result_created":
      return `结果已保存：${String(entry.stepId ?? "未记录")}`;
    case "saved_result_deleted":
      return `备选结果已删除：${String(entry.savedResultId ?? "未记录")}`;
    default:
      return event;
  }
}

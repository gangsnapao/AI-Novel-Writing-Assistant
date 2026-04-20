import type { ReviewRecord } from "@ai-novel/shared/types/Writing-Assistant/review";
import type { WorkflowRunStep } from "@ai-novel/shared/types/Writing-Assistant/workflow";
import { Badge } from "@/components/ui/badge";
import {
  badgeVariantForStatus,
  formatTime,
  reviewPolicyLabel,
  reviewBadgeVariant,
  reviewStatusLabel,
  retryStrategyLabel,
  stepStatusLabel,
} from "./workflowRunPanel.shared";

interface WorkflowRunSidebarProps {
  steps: WorkflowRunStep[];
  reviews: ReviewRecord[];
  selectedStepId: string;
  onSelectStep: (stepId: string) => void;
}

export default function WorkflowRunSidebar({
  steps,
  reviews,
  selectedStepId,
  onSelectStep,
}: WorkflowRunSidebarProps) {
  return (
    <div className="space-y-4">
      <div className="rounded-lg border p-4">
        <div className="text-sm font-medium">步骤时间线</div>
        <div className="mt-3 space-y-2">
          {steps.map((step) => (
            <button
              key={step.id}
              type="button"
              onClick={() => onSelectStep(step.id)}
              className={`w-full rounded-lg border p-3 text-left transition-colors ${
                selectedStepId === step.id ? "border-primary bg-primary/5" : "hover:bg-muted/40"
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <div className="text-sm font-medium">{step.seq}. {step.nodeName}</div>
                <Badge variant={badgeVariantForStatus(step.status)}>{stepStatusLabel(step.status)}</Badge>
              </div>
              <div className="mt-2 text-xs text-muted-foreground">
                {step.nodeId} · 重试 {step.retryCount} 次 · {formatTime(step.finishedAt ?? step.startedAt)}
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-lg border p-4">
        <div className="text-sm font-medium">审核记录</div>
        <div className="mt-3 space-y-3">
          {reviews.length ? reviews.map((review) => (
            <div key={review.id} className="rounded-md border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={reviewBadgeVariant(review.status)}>{reviewStatusLabel(review.status)}</Badge>
                <div className="text-sm font-medium">步骤 {review.stepId}</div>
              </div>
              <div className="mt-2 text-xs text-muted-foreground">
                审核策略：{reviewPolicyLabel(review.policy)} · 审核人：{review.reviewer || "未记录"} · 更新时间：{formatTime(review.updatedAt)}
              </div>
              {review.retryStrategy ? (
                <div className="mt-1 text-xs text-muted-foreground">处理方式：{retryStrategyLabel(review.retryStrategy)}</div>
              ) : null}
              {review.decisionNote ? <div className="mt-2 text-sm">{review.decisionNote}</div> : null}
            </div>
          )) : (
            <div className="text-sm text-muted-foreground">当前还没有审核记录。</div>
          )}
        </div>
      </div>
    </div>
  );
}

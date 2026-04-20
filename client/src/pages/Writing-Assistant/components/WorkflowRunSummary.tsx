import type { WorkflowRun, WorkflowRunStep } from "@ai-novel/shared/types/Writing-Assistant/workflow";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import WritingAssistantActionNotes from "./WritingAssistantActionNotes";
import { runStatusLabel } from "./workflowRunPanel.shared";

interface WorkflowRunSummaryProps {
  run: WorkflowRun;
  stepStats: {
    total: number;
    completed: number;
    waitingReview: number;
    failed: number;
  };
  onResume: () => void;
  onCancel: () => void;
  onFocusStep: (status: WorkflowRunStep["status"]) => void;
  isResuming: boolean;
  isCancelling: boolean;
}

export default function WorkflowRunSummary({
  run,
  stepStats,
  onResume,
  onCancel,
  onFocusStep,
  isResuming,
  isCancelling,
}: WorkflowRunSummaryProps) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <div className="text-base font-semibold">{run.templateName}</div>
        <Badge variant="outline">{runStatusLabel(run.status)}</Badge>
      </div>

      <div className="grid gap-3 md:grid-cols-4">
        <div className="rounded-lg border p-4">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">总步骤</div>
          <div className="mt-2 text-2xl font-semibold">{stepStats.total}</div>
        </div>
        <div className="rounded-lg border p-4">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">已完成</div>
          <div className="mt-2 text-2xl font-semibold">{stepStats.completed}</div>
        </div>
        <div className="rounded-lg border p-4">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">待审核</div>
          <div className="mt-2 text-2xl font-semibold">{stepStats.waitingReview}</div>
        </div>
        <div className="rounded-lg border p-4">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">失败</div>
          <div className="mt-2 text-2xl font-semibold">{stepStats.failed}</div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={onResume} disabled={isResuming}>
          {isResuming ? "继续中..." : "继续运行"}
        </Button>
        <Button type="button" variant="destructive" onClick={onCancel} disabled={isCancelling}>
          {isCancelling ? "取消中..." : "取消运行"}
        </Button>
        <Button type="button" variant="outline" onClick={() => onFocusStep("waiting_review")} disabled={!stepStats.waitingReview}>
          跳到待审核步骤
        </Button>
        <Button type="button" variant="outline" onClick={() => onFocusStep("failed")} disabled={!stepStats.failed}>
          跳到失败步骤
        </Button>
      </div>

      <WritingAssistantActionNotes
        notes={[
          { label: "继续运行", description: "让当前这次运行从挂起或审核后的状态继续往后推进。" },
          { label: "取消运行", description: "终止当前这次运行，并把备注作为取消原因记录下来。" },
          { label: "跳到待审核步骤", description: "快速跳到最需要人工确认的节点。" },
          { label: "跳到失败步骤", description: "快速查看错误原因并决定是否重跑。" },
        ]}
      />
    </>
  );
}

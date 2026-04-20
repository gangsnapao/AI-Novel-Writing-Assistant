import type { ReviewRetryStrategy } from "@ai-novel/shared/types/Writing-Assistant/review";
import type { WorkflowRunStep } from "@ai-novel/shared/types/Writing-Assistant/workflow";
import type {
  WritingAssistantAssetPackage,
  WritingAssistantAssetType,
} from "@ai-novel/shared/types/Writing-Assistant/assetTransfer";
import type { CreativeHubThread } from "@ai-novel/shared/types/creativeHub";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import WritingAssistantActionNotes from "./WritingAssistantActionNotes";
import WorkflowMultiAgentTrace from "./WorkflowMultiAgentTrace";
import {
  badgeVariantForStatus,
  formatJson,
  formatTime,
  stepStatusLabel,
  type StepActionState,
} from "./workflowRunPanel.shared";

const NODE_TYPE_LABELS: Record<WorkflowRunStep["nodeType"], string> = {
  llm_task: "创作步骤",
  review_gate: "人工审核",
  multi_agent_task: "多角色协作",
};

const REVIEW_POLICY_LABELS: Record<NonNullable<WorkflowRunStep["reviewPolicy"]>, string> = {
  none: "无需审核",
  optional: "可选审核",
  required: "必须审核",
  on_fail: "失败时审核",
};

const ASSET_TYPE_LABELS: Record<WritingAssistantAssetType, string> = {
  world_package: "世界观包",
  character_package: "角色包",
  chapter_package: "章节包",
};

const ASSET_STATUS_LABELS: Record<WritingAssistantAssetPackage["status"], string> = {
  draft: "草稿",
  sent_to_hub: "已发送",
  in_refinement: "整理中",
  approved_for_apply: "待应用",
  applied: "已应用",
  rejected: "已拒绝",
};

interface StepTransferState {
  targetThreadId: string;
  createThreadTitle: string;
}

interface WorkflowRunStepDetailProps {
  step: WorkflowRunStep | null;
  assetPackages: WritingAssistantAssetPackage[];
  availableThreads: CreativeHubThread[];
  transferState: StepTransferState;
  onTransferStateChange: (nextState: StepTransferState) => void;
  actionState: StepActionState;
  onActionChange: (nextState: StepActionState) => void;
  onExportAsset: (stepId: string, assetType: WritingAssistantAssetType) => void;
  onSendAsset: (packageId: string) => void;
  onRetry: (stepId: string) => void;
  onSaveResult: (stepId: string, payload: { title?: string; note?: string }) => void;
  onApprove: (stepId: string, payload: { reviewer?: string; note?: string }) => void;
  onReject: (
    stepId: string,
    payload: { reviewer?: string; note?: string; retryStrategy?: ReviewRetryStrategy },
  ) => void;
  isRetrying: boolean;
  isSavingResult: boolean;
  isApproving: boolean;
  isRejecting: boolean;
  isExportingAsset: boolean;
  isSendingAsset: boolean;
}

export default function WorkflowRunStepDetail({
  step,
  assetPackages,
  availableThreads,
  transferState,
  onTransferStateChange,
  actionState,
  onActionChange,
  onExportAsset,
  onSendAsset,
  onRetry,
  onSaveResult,
  onApprove,
  onReject,
  isRetrying,
  isSavingResult,
  isApproving,
  isRejecting,
  isExportingAsset,
  isSendingAsset,
}: WorkflowRunStepDetailProps) {
  if (!step) {
    return null;
  }

  return (
    <div className="rounded-lg border p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="text-base font-semibold">{step.seq}. {step.nodeName}</div>
        <Badge variant={badgeVariantForStatus(step.status)}>{stepStatusLabel(step.status)}</Badge>
        <Badge variant="outline">{NODE_TYPE_LABELS[step.nodeType]}</Badge>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border bg-muted/20 p-3">
          <div className="text-xs text-muted-foreground">执行角色</div>
          <div className="mt-1 text-sm font-medium">{step.agentProfileId || "系统自动处理"}</div>
        </div>
        <div className="rounded-lg border bg-muted/20 p-3">
          <div className="text-xs text-muted-foreground">审核要求</div>
          <div className="mt-1 text-sm font-medium">{step.reviewPolicy ? REVIEW_POLICY_LABELS[step.reviewPolicy] : "无需审核"}</div>
        </div>
        <div className="rounded-lg border bg-muted/20 p-3">
          <div className="text-xs text-muted-foreground">开始时间</div>
          <div className="mt-1 text-sm font-medium">{formatTime(step.startedAt)}</div>
        </div>
        <div className="rounded-lg border bg-muted/20 p-3">
          <div className="text-xs text-muted-foreground">结束时间</div>
          <div className="mt-1 text-sm font-medium">{formatTime(step.finishedAt)}</div>
        </div>
      </div>

      {step.summary ? <div className="mt-4 text-sm">{step.summary}</div> : null}
      {step.error ? <div className="mt-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{step.error}</div> : null}
      {step.issues?.length ? (
        <div className="mt-3 rounded-md border bg-amber-50 p-3">
          <div className="text-sm font-medium text-amber-900">需要关注的问题</div>
          <div className="mt-2 space-y-1 text-sm text-amber-900">
            {step.issues.map((issue, index) => (
              <div key={`${step.id}-issue-${index}`}>{issue}</div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        {(step.status === "failed" || step.status === "waiting_review") ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onRetry(step.id)}
            disabled={isRetrying}
          >
            重跑此步
          </Button>
        ) : null}
        {step.outputSnapshot ? (
          <Button
            type="button"
            size="sm"
            onClick={() => onSaveResult(step.id, {
              title: actionState.resultTitle || undefined,
              note: actionState.note || undefined,
            })}
            disabled={isSavingResult}
          >
            {isSavingResult ? "保存中..." : "保存为备选"}
          </Button>
        ) : null}
      </div>

      {step.outputSnapshot ? (
        <div className="mt-4 rounded-lg border border-dashed bg-muted/20 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-medium">创作资产导出</div>
              <div className="mt-1 text-xs text-muted-foreground">
                当前步骤已有输出，可导出为世界观、角色或章节资产包，再发送到 Creative Hub 继续整理。
              </div>
            </div>
            <Badge variant="outline">Step Output 可导出</Badge>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {(["world_package", "character_package", "chapter_package"] as WritingAssistantAssetType[]).map((assetType) => (
              <Button
                key={assetType}
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onExportAsset(step.id, assetType)}
                disabled={isExportingAsset}
              >
                {isExportingAsset ? "导出中..." : `导出为${ASSET_TYPE_LABELS[assetType]}`}
              </Button>
            ))}
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <Select
              value={transferState.targetThreadId || "__new__"}
              onValueChange={(value) => onTransferStateChange({
                ...transferState,
                targetThreadId: value === "__new__" ? "" : value,
              })}
            >
              <SelectTrigger>
                <SelectValue placeholder="选择 Creative Hub 线程" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__new__">发送到新线程</SelectItem>
                {availableThreads.map((thread) => (
                  <SelectItem key={thread.id} value={thread.id}>
                    {thread.title} ({thread.id.slice(0, 8)})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              value={transferState.createThreadTitle}
              onChange={(event) => onTransferStateChange({
                ...transferState,
                createThreadTitle: event.target.value,
              })}
              placeholder="新线程标题，不填则使用资产包标题"
            />
          </div>

          {assetPackages.length > 0 ? (
            <div className="mt-4 space-y-3">
              {assetPackages.map((assetPackage) => (
                <div key={assetPackage.id} className="rounded-lg border bg-background p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="text-sm font-medium">{assetPackage.title}</div>
                    <Badge variant="outline">{ASSET_TYPE_LABELS[assetPackage.assetType]}</Badge>
                    <Badge variant="secondary">{ASSET_STATUS_LABELS[assetPackage.status]}</Badge>
                  </div>
                  {assetPackage.summary ? (
                    <div className="mt-2 text-sm text-muted-foreground">{assetPackage.summary}</div>
                  ) : null}
                  <div className="mt-2 text-xs text-muted-foreground">
                    来源：Run {assetPackage.workflowRunId.slice(0, 8)} / Step {assetPackage.stepId.slice(0, 8)}
                  </div>
                  {assetPackage.sentThreadId ? (
                    <div className="mt-1 text-xs text-muted-foreground">
                      已发送到 Thread {assetPackage.sentThreadId.slice(0, 8)}
                    </div>
                  ) : null}
                  <div className="mt-3">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => onSendAsset(assetPackage.id)}
                      disabled={isSendingAsset}
                    >
                      {isSendingAsset ? "发送中..." : "发送到 Creative Hub"}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-4 text-xs text-muted-foreground">
              还没有导出的资产包。先从上面选择一个资产类型导出。
            </div>
          )}
        </div>
      ) : null}

      {(step.status === "failed" || step.status === "waiting_review" || step.outputSnapshot) ? (
        <div className="mt-3 rounded-lg border border-dashed bg-muted/20 p-3 text-sm text-muted-foreground">
          “保存为备选”会把当前步骤结果单独存入备选库，便于比较不同流程、不同角色或不同提示词下的结果差异。
        </div>
      ) : null}

      {step.outputSnapshot ? (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <Input
            value={actionState.resultTitle}
            onChange={(event) => onActionChange({
              ...actionState,
              resultTitle: event.target.value,
            })}
            placeholder="备选结果标题，例如 第 2 版审校稿"
          />
          <div className="rounded-lg border bg-muted/20 p-3 text-sm text-muted-foreground">
            不填标题时，系统会自动用步骤名和时间生成一个默认名称。
          </div>
        </div>
      ) : null}

      {step.status === "waiting_review" ? (
        <div className="mt-4 space-y-3 rounded-lg border border-dashed p-3">
          <div className="text-sm font-medium">审核动作</div>
          <WritingAssistantActionNotes
            notes={[
              { label: "审核通过", description: "确认结果可接受，并允许工作流继续进入后续步骤。" },
              { label: "驳回并处理", description: "记录原因后按策略重跑当前步，或直接结束本次运行。" },
              { label: "驳回策略", description: "当前支持重跑此步或结束本次运行两种处理方式。" },
            ]}
          />
          <div className="grid gap-3 md:grid-cols-2">
            <Input
              value={actionState.reviewer}
              onChange={(event) => onActionChange({
                ...actionState,
                reviewer: event.target.value,
              })}
              placeholder="审核人，例如 fandegang"
            />
            <Select
              value={actionState.retryStrategy}
              onValueChange={(value) => onActionChange({
                ...actionState,
                retryStrategy: value as ReviewRetryStrategy,
              })}
            >
              <SelectTrigger>
                <SelectValue placeholder="选择驳回策略" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="retry_current_step">重跑当前步骤</SelectItem>
                <SelectItem value="cancel_run">结束本次运行</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <textarea
            value={actionState.note}
            onChange={(event) => onActionChange({
              ...actionState,
              note: event.target.value,
            })}
            className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            placeholder="审核意见、修正要求或通过说明。"
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => onApprove(step.id, {
                reviewer: actionState.reviewer || undefined,
                note: actionState.note || undefined,
              })}
              disabled={isApproving}
            >
              审核通过
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={() => onReject(step.id, {
                reviewer: actionState.reviewer || undefined,
                note: actionState.note || undefined,
                retryStrategy: actionState.retryStrategy,
              })}
              disabled={isRejecting}
            >
              驳回并处理
            </Button>
          </div>
        </div>
      ) : null}

      <WorkflowMultiAgentTrace outputSnapshot={step.outputSnapshot} />

      <details className="mt-4 rounded-lg border bg-muted/10 p-4">
        <summary className="cursor-pointer text-sm font-medium">查看技术详情</summary>
        <div className="mt-3 grid gap-2 text-xs text-muted-foreground md:grid-cols-2">
          <div>步骤编号：{step.nodeId}</div>
          <div>模型记录：{step.model || "未记录"}</div>
        </div>
        <div className="mt-4 grid gap-4 xl:grid-cols-2">
          <div>
            <div className="mb-1 text-xs font-medium text-muted-foreground">输入快照</div>
            <pre className="overflow-x-auto rounded-md bg-slate-950 p-3 text-xs text-slate-100">{formatJson(step.inputSnapshot)}</pre>
          </div>
          <div>
            <div className="mb-1 text-xs font-medium text-muted-foreground">输出快照</div>
            <pre className="overflow-x-auto rounded-md bg-slate-950 p-3 text-xs text-slate-100">{formatJson(step.outputSnapshot)}</pre>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1 text-xs font-medium text-muted-foreground">最终提示词</div>
          <pre className="overflow-x-auto whitespace-pre-wrap rounded-md bg-slate-950 p-3 text-xs text-slate-100">
            {step.composedPrompt || "暂无记录"}
          </pre>
        </div>
      </details>
    </div>
  );
}

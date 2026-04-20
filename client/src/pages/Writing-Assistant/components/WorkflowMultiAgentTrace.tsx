import {
  isMultiAgentStepOutput,
  type MultiAgentRunRecord,
  type MultiAgentStepOutput,
} from "@ai-novel/shared/types/Writing-Assistant/multiAgent";
import { Badge } from "@/components/ui/badge";

interface WorkflowMultiAgentTraceProps {
  outputSnapshot?: Record<string, unknown> | null;
}

function formatJson(value: unknown): string {
  return JSON.stringify(value ?? null, null, 2);
}

function phaseLabel(phase: MultiAgentRunRecord["phase"]): string {
  if (phase === "primary") {
    return "主产出";
  }
  if (phase === "review") {
    return "审阅";
  }
  if (phase === "aggregate") {
    return "聚合";
  }
  return "串行";
}

function modeLabel(mode: MultiAgentStepOutput["mode"]): string {
  return mode === "parallel_review" ? "并行审阅" : "串行协作";
}

function renderAgentRunCard(run: MultiAgentRunRecord, title: string) {
  return (
    <div key={`${run.phase}-${run.agentId}-${title}`} className="rounded-lg border bg-muted/20 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="text-sm font-semibold">{title}</div>
        <Badge variant="secondary">{phaseLabel(run.phase)}</Badge>
        <Badge variant="outline">{run.agentName}</Badge>
        <Badge variant="outline">{run.agentId}</Badge>
      </div>

      <div className="mt-2 grid gap-2 text-xs text-muted-foreground md:grid-cols-2">
        <div>服务提供方：{run.provider || "未记录"}</div>
        <div>模型：{run.model || "未记录"}</div>
      </div>

      <div className="mt-3 rounded-md border bg-background p-3 text-sm">
        {run.summary || "暂无摘要。"}
      </div>

      <details className="mt-3 rounded-md border bg-background p-3">
        <summary className="cursor-pointer text-sm font-medium">查看输出快照</summary>
        <pre className="mt-3 overflow-x-auto rounded-md bg-slate-950 p-3 text-xs text-slate-100">
          {formatJson(run.output)}
        </pre>
      </details>

      <details className="mt-3 rounded-md border bg-background p-3">
        <summary className="cursor-pointer text-sm font-medium">查看提示词与元信息</summary>
        <div className="mt-3 space-y-3">
          <div>
            <div className="mb-1 text-xs font-medium text-muted-foreground">最终提示词</div>
            <pre className="overflow-x-auto whitespace-pre-wrap rounded-md bg-slate-950 p-3 text-xs text-slate-100">
              {run.composedPrompt || "暂无记录"}
            </pre>
          </div>
          <div>
            <div className="mb-1 text-xs font-medium text-muted-foreground">提示词元信息</div>
            <pre className="overflow-x-auto rounded-md bg-slate-950 p-3 text-xs text-slate-100">
              {formatJson(run.composedPromptMeta)}
            </pre>
          </div>
        </div>
      </details>
    </div>
  );
}

export default function WorkflowMultiAgentTrace({ outputSnapshot }: WorkflowMultiAgentTraceProps) {
  if (!isMultiAgentStepOutput(outputSnapshot)) {
    return null;
  }

  return (
    <div className="mt-4 rounded-lg border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="text-sm font-semibold">多角色执行轨迹</div>
        <Badge variant="secondary">{modeLabel(outputSnapshot.mode)}</Badge>
      </div>

      {outputSnapshot.mode === "parallel_review" ? (
        <div className="mt-4 space-y-4">
          {renderAgentRunCard(outputSnapshot.primaryResult, "主执行角色")}

          <div>
            <div className="mb-2 text-sm font-medium">审阅角色</div>
            <div className="grid gap-3 xl:grid-cols-2">
              {outputSnapshot.reviewerResults.length ? outputSnapshot.reviewerResults.map((reviewer, index) => (
                renderAgentRunCard(reviewer, `审阅角色 ${index + 1}`)
              )) : (
                <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                  当前没有配置审阅角色。
                </div>
              )}
            </div>
          </div>

          {renderAgentRunCard(outputSnapshot.aggregateResult, "汇总角色")}

          {"consolidatedIssues" in outputSnapshot.aggregateResult.output
            && Array.isArray(outputSnapshot.aggregateResult.output.consolidatedIssues)
            && outputSnapshot.aggregateResult.output.consolidatedIssues.length ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                <div className="text-sm font-medium text-amber-950">聚合问题列表</div>
                <pre className="mt-3 overflow-x-auto rounded-md bg-amber-100/70 p-3 text-xs text-amber-950">
                  {formatJson(outputSnapshot.aggregateResult.output.consolidatedIssues)}
                </pre>
              </div>
            ) : null}
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {outputSnapshot.agentRuns.map((run, index) => renderAgentRunCard(run, `角色 ${index + 1}`))}
          <div className="rounded-lg border bg-background p-4">
            <div className="text-sm font-medium">最终产出</div>
            <pre className="mt-3 overflow-x-auto rounded-md bg-slate-950 p-3 text-xs text-slate-100">
              {formatJson(outputSnapshot.finalResult)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

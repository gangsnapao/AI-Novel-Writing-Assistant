import type { WorkflowRun } from "@ai-novel/shared/types/Writing-Assistant/workflow";
import { Badge } from "@/components/ui/badge";
import {
  formatJson,
  formatTime,
  summarizeTimelineEvent,
} from "./workflowRunPanel.shared";

interface WorkflowRunArtifactsProps {
  run: WorkflowRun;
  sortedTimeline: Array<Record<string, unknown>>;
}

export default function WorkflowRunArtifacts({
  run,
  sortedTimeline,
}: WorkflowRunArtifactsProps) {
  return (
    <>
      <div className="rounded-lg border p-4">
        <div className="text-sm font-medium">运行输出</div>
        <pre className="mt-3 overflow-x-auto rounded-md bg-slate-950 p-3 text-xs text-slate-100">
          {formatJson(run.output)}
        </pre>
      </div>

      <div className="rounded-lg border p-4">
        <div className="text-sm font-medium">运行事件时间线</div>
        <div className="mt-3 space-y-3">
          {sortedTimeline.length ? sortedTimeline.map((entry, index) => (
            <div key={`${index}-${String(entry.at ?? index)}`} className="rounded-md border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{String(entry.event ?? "unknown")}</Badge>
                <div className="text-sm font-medium">{summarizeTimelineEvent(entry)}</div>
              </div>
              <div className="mt-2 text-xs text-muted-foreground">{formatTime(typeof entry.at === "string" ? entry.at : null)}</div>
              <pre className="mt-3 overflow-x-auto whitespace-pre-wrap text-xs">{formatJson(entry)}</pre>
            </div>
          )) : (
            <div className="text-sm text-muted-foreground">暂无时间线数据。</div>
          )}
        </div>
      </div>
    </>
  );
}

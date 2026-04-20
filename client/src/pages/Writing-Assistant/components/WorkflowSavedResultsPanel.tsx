import type { WorkflowSavedResult } from "@ai-novel/shared/types/Writing-Assistant/workflow";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatJson, formatTime } from "./workflowRunPanel.shared";

interface WorkflowSavedResultsPanelProps {
  results: WorkflowSavedResult[];
  deletingResultId: string | null;
  onDelete: (savedResultId: string) => void;
}

export default function WorkflowSavedResultsPanel({
  results,
  deletingResultId,
  onDelete,
}: WorkflowSavedResultsPanelProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">结果备选库</CardTitle>
        <CardDescription>把满意的步骤结果保存下来，后续可以横向比较，不需要的备选也可以直接删除。</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {results.length ? results.map((result) => (
          <div key={result.id} className="rounded-lg border p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium">{result.title}</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  步骤 {result.stepSeq} · {result.stepNodeName} · 保存于 {formatTime(result.createdAt)}
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onDelete(result.id)}
                disabled={deletingResultId === result.id}
              >
                {deletingResultId === result.id ? "删除中..." : "删除备选"}
              </Button>
            </div>

            {result.note ? (
              <div className="mt-3 rounded-md border bg-muted/20 p-3 text-sm text-muted-foreground">
                {result.note}
              </div>
            ) : null}

            {result.summary ? <div className="mt-3 text-sm">{result.summary}</div> : null}

            <details className="mt-3 rounded-lg border bg-muted/10 p-4">
              <summary className="cursor-pointer text-sm font-medium">查看结果详情</summary>
              <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-md bg-slate-950 p-3 text-xs text-slate-100">
                {formatJson(result.outputSnapshot)}
              </pre>
            </details>
          </div>
        )) : (
          <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            当前还没有保存的备选结果。运行步骤后点击“保存为备选”，就可以把不同流程或不同提示词的输出保留下来做比较。
          </div>
        )}
      </CardContent>
    </Card>
  );
}

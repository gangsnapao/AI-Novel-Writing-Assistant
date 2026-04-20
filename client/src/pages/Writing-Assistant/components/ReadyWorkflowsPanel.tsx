import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import type { WorkflowRunDetail, WorkflowTemplateSummary } from "@ai-novel/shared/types/Writing-Assistant/workflow";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { createWritingAssistantRun } from "@/api/writingAssistant";
import { buildWorkflowRunInput, extractReadableWorkflowOutput } from "./workflowBuilderHelpers";

interface ReadyWorkflowsPanelProps {
  templates: WorkflowTemplateSummary[];
  onOpenBuilder: (templateId: string) => void;
  onOpenRun: (runId: string) => void;
}

export default function ReadyWorkflowsPanel({
  templates,
  onOpenBuilder,
  onOpenRun,
}: ReadyWorkflowsPanelProps) {
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [runtimeOverrides, setRuntimeOverrides] = useState<Record<string, string>>({});
  const [latestRuns, setLatestRuns] = useState<Record<string, WorkflowRunDetail>>({});
  const [activeTemplateId, setActiveTemplateId] = useState("");

  const orderedTemplates = useMemo(() => {
    const published = templates.filter((template) => template.status === "published");
    const drafts = templates.filter((template) => template.status !== "published");
    return [...published, ...drafts];
  }, [templates]);

  const runMutation = useMutation({
    mutationFn: async (templateId: string) => {
      const rawInput = inputs[templateId]?.trim();
      if (!rawInput) {
        throw new Error("请先输入创作内容，再运行流程。");
      }
      setActiveTemplateId(templateId);
      return createWritingAssistantRun({
        templateId,
        input: buildWorkflowRunInput(rawInput),
        runtimePromptOverride: runtimeOverrides[templateId]?.trim() || undefined,
      });
    },
    onSuccess: (response, templateId) => {
      const runDetail = response.data;
      if (!runDetail) {
        return;
      }
      setLatestRuns((current) => ({ ...current, [templateId]: runDetail }));
      toast.success("流程已启动，可以继续查看结果。");
    },
    onSettled: () => {
      setActiveTemplateId("");
    },
  });

  return (
    <div className="space-y-4">
      <Card className="border-slate-200 bg-[linear-gradient(135deg,rgba(255,249,240,0.96),rgba(242,250,255,0.96))]">
        <CardHeader>
          <CardTitle>可直接使用的流程</CardTitle>
          <CardDescription>
            这里展示已经保存好的流程。填入小说概括、大纲、简介或灵感后，就可以直接运行。
          </CardDescription>
        </CardHeader>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        {orderedTemplates.map((template) => {
          const latestRun = latestRuns[template.id] ?? null;
          const readableOutput = extractReadableWorkflowOutput(latestRun);
          const isRunning = activeTemplateId === template.id && runMutation.isPending;

          return (
            <Card key={template.id} className="h-full">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-lg">{template.name}</CardTitle>
                    <CardDescription>{template.description || "暂无说明"}</CardDescription>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {template.status === "published" ? "已发布，可直接使用" : "草稿，也可以先试运行"}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="text-sm font-medium">创作输入</div>
                  <textarea
                    value={inputs[template.id] ?? ""}
                    onChange={(event) => setInputs((current) => ({ ...current, [template.id]: event.target.value }))}
                    className="min-h-32 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    placeholder="输入小说故事概括、大纲、简介想法，或你想让流程处理的原始内容。"
                  />
                </div>

                <div className="space-y-2">
                  <div className="text-sm font-medium">补充要求</div>
                  <textarea
                    value={runtimeOverrides[template.id] ?? ""}
                    onChange={(event) => setRuntimeOverrides((current) => ({ ...current, [template.id]: event.target.value }))}
                    className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    placeholder="例如：偏热血、强化人物冲突、避免百科式说明。"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button type="button" onClick={() => runMutation.mutate(template.id)} disabled={isRunning}>
                    {isRunning ? "运行中..." : "立即运行"}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => onOpenBuilder(template.id)}>
                    去搭建页修改
                  </Button>
                  {latestRun?.run.id ? (
                    <Button type="button" variant="outline" onClick={() => onOpenRun(latestRun.run.id)}>
                      查看运行详情
                    </Button>
                  ) : null}
                </div>

                <div className="rounded-xl border bg-muted/20 p-4">
                  <div className="text-sm font-medium">最新输出</div>
                  <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap rounded-md bg-slate-950 p-3 text-xs text-slate-100">
                    {latestRun ? readableOutput : "运行后，这里会直接展示多角色协作生成的内容。"}
                  </pre>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

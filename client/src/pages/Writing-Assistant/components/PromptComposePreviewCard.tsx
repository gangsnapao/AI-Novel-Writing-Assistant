import type { AgentProfile } from "@ai-novel/shared/types/agent";
import type { ComposedPromptPreview } from "@ai-novel/shared/types/Writing-Assistant/prompting";
import type { WorkflowNodeDefinition, WorkflowTemplateSummary } from "@ai-novel/shared/types/Writing-Assistant/workflow";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import WritingAssistantActionNotes from "./WritingAssistantActionNotes";
import type { PreviewDraftState } from "./promptPanelState";

interface PromptComposePreviewCardProps {
  previewDraft: PreviewDraftState;
  workflows: WorkflowTemplateSummary[];
  workflowNodes: WorkflowNodeDefinition[];
  agents: AgentProfile[];
  isPreviewing: boolean;
  previewResult?: ComposedPromptPreview;
  onChange: (updater: (current: PreviewDraftState) => PreviewDraftState) => void;
  onPreview: () => void;
}

export default function PromptComposePreviewCard({
  previewDraft,
  workflows,
  workflowNodes,
  agents,
  isPreviewing,
  previewResult,
  onChange,
  onPreview,
}: PromptComposePreviewCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">拼装预览</CardTitle>
        <CardDescription>从系统层、角色层、节点层和临时补充要求组合出最终提示词。</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <WritingAssistantActionNotes
          notes={[
            { label: "预览最终提示词", description: "生成当前输入条件下的最终提示词，便于排查绑定是否生效。" },
            { label: "流程节点", description: "决定节点级提示词和执行入口的上下文。" },
            { label: "角色", description: "可手动指定预览角色，不填时会优先回退到节点默认绑定。" },
            { label: "临时补充要求", description: "只影响这次预览或运行，适合临时强调风格和约束。" },
          ]}
        />

        <div className="space-y-2">
          <div className="text-sm font-medium">工作流模板</div>
          <Select
            value={previewDraft.workflowTemplateId}
            onValueChange={(value) => onChange((current) => ({ ...current, workflowTemplateId: value, workflowNodeId: "" }))}
          >
            <SelectTrigger>
              <SelectValue placeholder="选择工作流模板" />
            </SelectTrigger>
            <SelectContent>
              {workflows.map((workflow) => (
                <SelectItem key={workflow.id} value={workflow.id}>{workflow.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <div className="text-sm font-medium">流程节点</div>
          <Select
            value={previewDraft.workflowNodeId}
            onValueChange={(value) => onChange((current) => ({ ...current, workflowNodeId: value }))}
          >
            <SelectTrigger>
              <SelectValue placeholder="选择流程节点" />
            </SelectTrigger>
            <SelectContent>
              {workflowNodes.map((node) => (
                <SelectItem key={node.id} value={node.id}>{node.name} · {node.id}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <div className="text-sm font-medium">角色</div>
          <Select
            value={previewDraft.agentId}
            onValueChange={(value) => onChange((current) => ({ ...current, agentId: value }))}
          >
            <SelectTrigger>
              <SelectValue placeholder="选择角色（可选）" />
            </SelectTrigger>
            <SelectContent>
              {agents.map((agent) => (
                <SelectItem key={agent.id} value={agent.id}>{agent.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <div className="text-sm font-medium">项目编号</div>
          <Input
            value={previewDraft.projectId}
            onChange={(event) => onChange((current) => ({ ...current, projectId: event.target.value }))}
            placeholder="可选，用于项目级提示词绑定"
          />
        </div>

        <div className="space-y-2">
          <div className="text-sm font-medium">临时补充要求</div>
          <textarea
            value={previewDraft.runtimeOverride}
            onChange={(event) => onChange((current) => ({ ...current, runtimeOverride: event.target.value }))}
            className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            placeholder="例如：强调连载感，减少设定百科味。"
          />
        </div>

        <Button
          type="button"
          onClick={onPreview}
          disabled={isPreviewing || !previewDraft.workflowNodeId}
        >
          {isPreviewing ? "生成中..." : "预览最终提示词"}
        </Button>

        {previewResult ? (
          <div className="space-y-3 rounded-lg border p-4">
            <div>
              <div className="text-sm font-medium">来源层级</div>
              <div className="mt-2 space-y-2">
                {previewResult.sources.map((source, index) => (
                  <div key={`${source.layer}-${index}`} className="text-sm text-muted-foreground">
                    {source.layer === "system" ? "系统层" : source.layer === "agent" ? "角色层" : source.layer === "workflow_node" ? "节点层" : source.layer === "project" ? "项目层" : "临时补充"} · {source.label} · 优先级 {source.priority}
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-2 text-sm font-medium">最终提示词</div>
              <pre className="overflow-x-auto whitespace-pre-wrap rounded-md bg-slate-950 p-3 text-xs text-slate-100">
                {previewResult.content || "暂无结果"}
              </pre>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            选择一个流程节点后点击“预览最终提示词”，这里会展示最终拼装结果和来源层级。
          </div>
        )}
      </CardContent>
    </Card>
  );
}

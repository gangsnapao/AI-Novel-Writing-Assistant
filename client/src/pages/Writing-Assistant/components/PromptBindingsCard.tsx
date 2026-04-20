import { useEffect, useMemo, useState } from "react";
import type { AgentProfile } from "@ai-novel/shared/types/agent";
import type {
  PromptBinding,
  PromptBindingTargetType,
} from "@ai-novel/shared/types/Writing-Assistant/prompting";
import type { WorkflowNodeDefinition, WorkflowTemplateSummary } from "@ai-novel/shared/types/Writing-Assistant/workflow";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import WritingAssistantActionNotes from "./WritingAssistantActionNotes";
import type { BindingDraftState, PreviewDraftState } from "./promptPanelState";

interface PromptBindingsCardProps {
  promptId: string;
  bindingDraft: BindingDraftState;
  previewDraft: PreviewDraftState;
  agents: AgentProfile[];
  workflows: WorkflowTemplateSummary[];
  workflowNodes: WorkflowNodeDefinition[];
  bindings: PromptBinding[];
  isBindingsLoading: boolean;
  isBindingCreating: boolean;
  updatingBindingId: string | null;
  onBindingDraftChange: (updater: (current: BindingDraftState) => BindingDraftState) => void;
  onPreviewDraftChange: (updater: (current: PreviewDraftState) => PreviewDraftState) => void;
  onCreateBinding: () => void;
  onToggleBinding: (binding: PromptBinding) => void;
  onPriorityChange: (binding: PromptBinding, priority: number) => void;
}

function formatTargetLabel(
  binding: PromptBinding,
  agents: AgentProfile[],
  workflows: WorkflowTemplateSummary[],
  workflowNodes: WorkflowNodeDefinition[],
): string {
  if (binding.targetType === "agent") {
    return agents.find((agent) => agent.id === binding.targetId)?.name ?? binding.targetId;
  }
  if (binding.targetType === "workflow_node") {
    const node = workflowNodes.find((item) => item.id === binding.targetId);
    if (node) {
      return `${node.name} · ${node.id}`;
    }
    return workflows.find((workflow) => workflow.id === binding.targetId)?.name ?? binding.targetId;
  }
  return binding.targetId;
}

function targetTypeLabel(value: "all" | PromptBindingTargetType): string {
  if (value === "all") {
    return "全部";
  }
  if (value === "agent") {
    return "角色";
  }
  if (value === "workflow_node") {
    return "流程节点";
  }
  return "项目";
}

export default function PromptBindingsCard({
  promptId,
  bindingDraft,
  previewDraft,
  agents,
  workflows,
  workflowNodes,
  bindings,
  isBindingsLoading,
  isBindingCreating,
  updatingBindingId,
  onBindingDraftChange,
  onPreviewDraftChange,
  onCreateBinding,
  onToggleBinding,
  onPriorityChange,
}: PromptBindingsCardProps) {
  const [filterTargetType, setFilterTargetType] = useState<"all" | PromptBindingTargetType>("all");
  const [filterKeyword, setFilterKeyword] = useState("");
  const [priorityDrafts, setPriorityDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    setPriorityDrafts(Object.fromEntries(bindings.map((binding) => [binding.id, String(binding.priority)])));
  }, [bindings]);

  const filteredBindings = useMemo(() => {
    const keyword = filterKeyword.trim().toLowerCase();
    return bindings.filter((binding) => {
      if (filterTargetType !== "all" && binding.targetType !== filterTargetType) {
        return false;
      }
      if (!keyword) {
        return true;
      }
      const label = formatTargetLabel(binding, agents, workflows, workflowNodes).toLowerCase();
      return label.includes(keyword) || binding.targetId.toLowerCase().includes(keyword);
    });
  }, [agents, bindings, filterKeyword, filterTargetType, workflowNodes, workflows]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">绑定管理</CardTitle>
        <CardDescription>创建、查看并启停当前提示词的绑定关系。</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <WritingAssistantActionNotes
          notes={[
            { label: "角色绑定", description: "适合作为某个角色的默认附加提示词。" },
            { label: "节点绑定", description: "只影响工作流里的单个节点，适合微调某一步执行风格。" },
            { label: "项目绑定", description: "面向具体项目生效，适合同一作品的长期风格约束。" },
            { label: "优先级", description: "数值越高越靠后叠加，通常也意味着覆盖优先级更高。" },
          ]}
        />

        <div className="rounded-lg border p-4">
          <div className="text-sm font-medium">新建绑定</div>
          <div className="mt-4 space-y-4">
            <div className="space-y-2">
              <div className="text-sm font-medium">绑定目标类型</div>
              <Select
                value={bindingDraft.targetType}
                onValueChange={(value) => onBindingDraftChange((current) => ({
                  ...current,
                  targetType: value as PromptBindingTargetType,
                  targetId: "",
                }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="选择目标类型" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="agent">角色</SelectItem>
                  <SelectItem value="workflow_node">流程节点</SelectItem>
                  <SelectItem value="project">项目</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {bindingDraft.targetType === "agent" ? (
              <div className="space-y-2">
                <div className="text-sm font-medium">角色</div>
                <Select
                  value={bindingDraft.targetId}
                  onValueChange={(value) => onBindingDraftChange((current) => ({ ...current, targetId: value }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="选择角色" />
                  </SelectTrigger>
                  <SelectContent>
                    {agents.map((agent) => (
                      <SelectItem key={agent.id} value={agent.id}>{agent.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            {bindingDraft.targetType === "workflow_node" ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="text-sm font-medium">工作流模板</div>
                  <Select
                    value={previewDraft.workflowTemplateId}
                    onValueChange={(value) => {
                      onPreviewDraftChange((current) => ({ ...current, workflowTemplateId: value, workflowNodeId: "" }));
                      onBindingDraftChange((current) => ({ ...current, targetId: "" }));
                    }}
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
                    value={bindingDraft.targetId}
                    onValueChange={(value) => onBindingDraftChange((current) => ({ ...current, targetId: value }))}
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
              </div>
            ) : null}

            {bindingDraft.targetType === "project" ? (
              <div className="space-y-2">
                <div className="text-sm font-medium">项目编号</div>
                <Input
                  value={bindingDraft.targetId}
                  onChange={(event) => onBindingDraftChange((current) => ({ ...current, targetId: event.target.value }))}
                  placeholder="输入项目编号"
                />
              </div>
            ) : null}

            <div className="grid gap-4 md:grid-cols-[1fr_120px]">
              <div className="space-y-2">
                <div className="text-sm font-medium">优先级</div>
                <Input
                  value={bindingDraft.priority}
                  onChange={(event) => onBindingDraftChange((current) => ({ ...current, priority: event.target.value }))}
                  placeholder="100"
                />
              </div>
              <div className="flex items-end justify-between rounded-lg border p-3">
                <div className="text-sm font-medium">启用</div>
                <Switch
                  checked={bindingDraft.enabled}
                  onCheckedChange={(checked) => onBindingDraftChange((current) => ({ ...current, enabled: checked }))}
                />
              </div>
            </div>

            <Button
              type="button"
              onClick={onCreateBinding}
              disabled={isBindingCreating || !promptId || !bindingDraft.targetId.trim()}
            >
              {isBindingCreating ? "绑定中..." : "创建绑定"}
            </Button>
          </div>
        </div>

        <div className="rounded-lg border p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm font-medium">已有绑定</div>
            <Badge variant="outline">{filteredBindings.length} / {bindings.length} 条</Badge>
          </div>

          <div className="mt-3 grid gap-3 md:grid-cols-[180px_minmax(0,1fr)]">
            <div className="space-y-2">
              <div className="text-sm font-medium">按目标类型筛选</div>
              <Select
                value={filterTargetType}
                onValueChange={(value) => setFilterTargetType(value as "all" | PromptBindingTargetType)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="选择筛选条件" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部</SelectItem>
                  <SelectItem value="agent">角色</SelectItem>
                  <SelectItem value="workflow_node">流程节点</SelectItem>
                  <SelectItem value="project">项目</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <div className="text-sm font-medium">关键字筛选</div>
              <Input
                value={filterKeyword}
                onChange={(event) => setFilterKeyword(event.target.value)}
                placeholder="按目标名称或目标编号过滤"
              />
            </div>
          </div>

          <div className="mt-3 space-y-3">
            {isBindingsLoading ? (
              <div className="text-sm text-muted-foreground">绑定列表加载中...</div>
            ) : filteredBindings.length ? filteredBindings.map((binding) => {
              const priorityDraft = priorityDrafts[binding.id] ?? String(binding.priority);
              const nextPriority = Number(priorityDraft);
              const canSavePriority = Number.isInteger(nextPriority) && nextPriority >= 0 && nextPriority !== binding.priority;
              return (
              <div key={binding.id} className="rounded-lg border bg-muted/20 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={binding.enabled ? "secondary" : "destructive"}>
                    {binding.enabled ? "已启用" : "已停用"}
                  </Badge>
                  <Badge variant="outline">{targetTypeLabel(binding.targetType)}</Badge>
                  <div className="text-sm font-medium">{formatTargetLabel(binding, agents, workflows, workflowNodes)}</div>
                </div>
                <div className="mt-2 text-xs text-muted-foreground">
                  目标编号：{binding.targetId} · 优先级：{binding.priority}
                </div>
                <div className="mt-3 grid gap-3 md:grid-cols-[140px_auto]">
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-muted-foreground">直接修改优先级</div>
                    <Input
                      value={priorityDraft}
                      onChange={(event) => setPriorityDrafts((current) => ({
                        ...current,
                        [binding.id]: event.target.value,
                      }))}
                      placeholder="100"
                    />
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onPriorityChange(binding, nextPriority)}
                      disabled={updatingBindingId === binding.id || !canSavePriority}
                    >
                      保存
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPriorityDrafts((current) => ({
                        ...current,
                        [binding.id]: String(binding.priority),
                      }))}
                      disabled={updatingBindingId === binding.id || priorityDraft === String(binding.priority)}
                    >
                      恢复原值
                    </Button>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onToggleBinding(binding)}
                    disabled={updatingBindingId === binding.id}
                  >
                    {updatingBindingId === binding.id
                      ? "更新中..."
                      : binding.enabled ? "停用绑定" : "启用绑定"}
                  </Button>
                </div>
              </div>
            ); }) : bindings.length ? (
              <div className="text-sm text-muted-foreground">
                当前筛选条件下没有匹配的绑定。你可以调整目标类型或关键字后再查看。
              </div>
            ) : (
              <div className="text-sm text-muted-foreground">
                当前提示词还没有绑定。先保存提示词，再选择角色、流程节点或项目创建绑定。
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

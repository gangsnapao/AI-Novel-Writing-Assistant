import type { AgentProfile } from "@ai-novel/shared/types/agent";
import type { WorkflowDefinition, WorkflowNodeDefinition } from "@ai-novel/shared/types/Writing-Assistant/workflow";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createAgentStep, createReviewStep, syncWorkflowLinearFlow } from "./workflowBuilderHelpers";

interface WorkflowAgentSequenceEditorProps {
  agents: AgentProfile[];
  definition: WorkflowDefinition;
  disabled?: boolean;
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  onChange: (definition: WorkflowDefinition) => void;
}

const NODE_TYPE_LABELS: Record<WorkflowNodeDefinition["type"], string> = {
  llm_task: "普通协作",
  review_gate: "人工审核",
  multi_agent_task: "多角色协作",
};

function updateNodes(
  definition: WorkflowDefinition,
  updater: (nodes: WorkflowNodeDefinition[]) => WorkflowNodeDefinition[],
): WorkflowDefinition {
  return syncWorkflowLinearFlow({
    ...definition,
    nodes: updater(definition.nodes),
  });
}

export default function WorkflowAgentSequenceEditor({
  agents,
  definition,
  disabled = false,
  selectedNodeId,
  onSelectNode,
  onChange,
}: WorkflowAgentSequenceEditorProps) {
  const uniqueAgentCount = new Set(definition.nodes.map((node) => node.agentId).filter(Boolean)).size;

  const moveNode = (nodeId: string, offset: -1 | 1) => {
    const index = definition.nodes.findIndex((node) => node.id === nodeId);
    const nextIndex = index + offset;
    if (index < 0 || nextIndex < 0 || nextIndex >= definition.nodes.length) {
      return;
    }
    onChange(updateNodes(definition, (nodes) => {
      const nextNodes = [...nodes];
      const [target] = nextNodes.splice(index, 1);
      nextNodes.splice(nextIndex, 0, target);
      return nextNodes;
    }));
  };

  const removeNode = (nodeId: string) => {
    const nextNodes = definition.nodes.filter((node) => node.id !== nodeId);
    const nextDefinition = syncWorkflowLinearFlow({
      ...definition,
      nodes: nextNodes,
    });
    onChange(nextDefinition);
    if (selectedNodeId === nodeId && nextNodes[0]) {
      onSelectNode(nextNodes[0].id);
    }
  };

  const updateNode = (nodeId: string, updater: (node: WorkflowNodeDefinition) => WorkflowNodeDefinition) => {
    onChange(updateNodes(definition, (nodes) => nodes.map((node) => (node.id === nodeId ? updater(node) : node))));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-base font-semibold">角色编排</div>
          <div className="text-sm text-muted-foreground">
            在这里决定本次流程要经过哪些角色、每个角色负责什么，以及它们的先后顺序。
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => {
              const nextNode = createAgentStep(definition.nodes.length + 1, agents[0]?.key ?? "planner_agent");
              onChange(updateNodes(definition, (nodes) => [...nodes, nextNode]));
              onSelectNode(nextNode.id);
            }}
          >
            新增角色步骤
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => {
              const nextNode = createReviewStep(definition.nodes.length + 1);
              onChange(updateNodes(definition, (nodes) => [...nodes, nextNode]));
              onSelectNode(nextNode.id);
            }}
          >
            新增审核步骤
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border bg-muted/20 p-3">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">步骤数量</div>
          <div className="mt-2 text-2xl font-semibold">{definition.nodes.length}</div>
        </div>
        <div className="rounded-xl border bg-muted/20 p-3">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">参与角色</div>
          <div className="mt-2 text-2xl font-semibold">{uniqueAgentCount}</div>
        </div>
        <div className="rounded-xl border bg-muted/20 p-3">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">当前入口</div>
          <div className="mt-2 text-sm font-semibold">{definition.nodes[0]?.name || "未设置"}</div>
        </div>
      </div>

      <div className="space-y-3">
        {definition.nodes.map((node, index) => {
          const selected = selectedNodeId === node.id;
          const agentName = agents.find((agent) => agent.key === node.agentId)?.name || "未绑定角色";

          return (
            <div
              key={node.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelectNode(node.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelectNode(node.id);
                }
              }}
              className={`w-full rounded-xl border p-4 text-left transition-colors ${
                selected
                  ? "border-primary bg-[linear-gradient(135deg,rgba(255,248,236,0.95),rgba(239,246,255,0.9))] shadow-sm"
                  : "bg-background hover:bg-muted/40"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                      selected ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
                    }`}
                    >
                      {index + 1}
                    </div>
                    <div className="text-sm font-semibold">{selected ? "当前编辑步骤" : "协作步骤"}</div>
                    <Badge variant="outline">{NODE_TYPE_LABELS[node.type]}</Badge>
                    <Badge variant="secondary">{agentName}</Badge>
                  </div>
                  <Input
                    value={node.name}
                    disabled={disabled}
                    onClick={(event) => event.stopPropagation()}
                    onChange={(event) => updateNode(node.id, (current) => ({ ...current, name: event.target.value }))}
                    placeholder="例如 世界观整理"
                  />
                  <Select
                    value={node.agentId?.trim() || "__none__"}
                    disabled={disabled}
                    onValueChange={(value) => updateNode(node.id, (current) => ({
                      ...current,
                      agentId: value === "__none__" ? null : value,
                    }))}
                  >
                    <SelectTrigger onClick={(event) => event.stopPropagation()}>
                      <SelectValue placeholder="选择角色" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">暂不绑定角色</SelectItem>
                      {agents.map((agent) => (
                        <SelectItem key={agent.id} value={agent.key}>{agent.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="text-xs text-muted-foreground">
                    当前角色：{agentName}。你可以重复使用同一个角色，也可以在不同步骤切换成不同角色。
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={disabled || index === 0}
                    onClick={(event) => {
                      event.stopPropagation();
                      moveNode(node.id, -1);
                    }}
                  >
                    上移
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={disabled || index === definition.nodes.length - 1}
                    onClick={(event) => {
                      event.stopPropagation();
                      moveNode(node.id, 1);
                    }}
                  >
                    下移
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={disabled || definition.nodes.length <= 1}
                    onClick={(event) => {
                      event.stopPropagation();
                      removeNode(node.id);
                    }}
                  >
                    删除
                  </Button>
                </div>
              </div>

              <div className="mt-3 rounded-lg border border-dashed bg-background/70 p-3 text-xs text-muted-foreground">
                {index === 0
                  ? "这里是流程起点，通常适合放“灵感整理”或“需求拆解”这类步骤。"
                  : index === definition.nodes.length - 1
                    ? "这里是流程收口位置，适合放审核、总结或最终成稿整理。"
                    : "这里是中间协作步骤，适合让角色继续扩写、修订、审阅或整理。"}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

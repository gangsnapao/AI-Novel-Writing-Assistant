import {
  WORKFLOW_EDGE_CONDITIONS,
  type WorkflowDefinition,
  type WorkflowEdgeDefinition,
} from "@ai-novel/shared/types/Writing-Assistant/workflow";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface WorkflowEdgeListEditorProps {
  definition: WorkflowDefinition;
  disabled: boolean;
  onChange: (definition: WorkflowDefinition) => void;
}

function createEdge(index: number, sourceId: string, targetId: string): WorkflowEdgeDefinition {
  return {
    id: `edge_${index}`,
    source: sourceId,
    target: targetId,
    condition: "success",
  };
}

const EDGE_CONDITION_LABELS: Record<WorkflowEdgeDefinition["condition"], string> = {
  success: "成功后继续",
  approved: "审核通过后继续",
  rejected: "驳回后流转",
  failed: "失败后流转",
  always: "总是进入",
};

export default function WorkflowEdgeListEditor({
  definition,
  disabled,
  onChange,
}: WorkflowEdgeListEditorProps) {
  const firstNodeId = definition.nodes[0]?.id ?? "";
  const secondNodeId = definition.nodes[1]?.id ?? firstNodeId;

  const updateEdge = (edgeId: string, updater: (edge: WorkflowEdgeDefinition) => WorkflowEdgeDefinition) => {
    onChange({
      ...definition,
      edges: definition.edges.map((edge) => (edge.id === edgeId ? updater(edge) : edge)),
    });
  };

  const toggleExitNode = (nodeId: string) => {
    const currentExitNodeIds = definition.exitNodeIds ?? [];
    const nextExitNodeIds = currentExitNodeIds.includes(nodeId)
      ? currentExitNodeIds.filter((item) => item !== nodeId)
      : [...currentExitNodeIds, nodeId];

    onChange({
      ...definition,
      exitNodeIds: nextExitNodeIds,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-sm font-medium">边与流程走向</div>
          <div className="text-xs text-muted-foreground">配置节点之间的推进条件，以及入口 / 出口节点。</div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || !firstNodeId}
          onClick={() => onChange({
            ...definition,
            edges: [...definition.edges, createEdge(definition.edges.length + 1, firstNodeId, secondNodeId)],
          })}
        >
          新增边
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <Select
          value={definition.entryNodeId || "__none__"}
          onValueChange={(value) => onChange({ ...definition, entryNodeId: value === "__none__" ? "" : value })}
          disabled={disabled}
        >
          <SelectTrigger>
            <SelectValue placeholder="入口节点" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">未设置入口节点</SelectItem>
            {definition.nodes.map((node) => (
              <SelectItem key={node.id} value={node.id}>{node.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="rounded-lg border p-3">
          <div className="text-sm font-medium">出口节点</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {definition.nodes.map((node) => {
              const isActive = (definition.exitNodeIds ?? []).includes(node.id);
              return (
                <Button
                  key={node.id}
                  type="button"
                  size="sm"
                  variant={isActive ? "default" : "outline"}
                  disabled={disabled}
                  onClick={() => toggleExitNode(node.id)}
                >
                  {node.name}
                </Button>
              );
            })}
          </div>
        </div>
      </div>

      {definition.edges.map((edge, index) => (
        <div key={edge.id} className="grid gap-3 rounded-lg border p-4 md:grid-cols-[1fr_1fr_180px_auto]">
          <Select
            value={edge.source}
            onValueChange={(value) => updateEdge(edge.id, (current) => ({ ...current, source: value }))}
            disabled={disabled}
          >
            <SelectTrigger>
              <SelectValue placeholder="起点步骤" />
            </SelectTrigger>
            <SelectContent>
              {definition.nodes.map((node) => (
                <SelectItem key={node.id} value={node.id}>{node.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={edge.target}
            onValueChange={(value) => updateEdge(edge.id, (current) => ({ ...current, target: value }))}
            disabled={disabled}
          >
            <SelectTrigger>
              <SelectValue placeholder="终点步骤" />
            </SelectTrigger>
            <SelectContent>
              {definition.nodes.map((node) => (
                <SelectItem key={node.id} value={node.id}>{node.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={edge.condition}
            onValueChange={(value) => updateEdge(edge.id, (current) => ({ ...current, condition: value as WorkflowEdgeDefinition["condition"] }))}
            disabled={disabled}
          >
            <SelectTrigger>
              <SelectValue placeholder="触发条件" />
            </SelectTrigger>
            <SelectContent>
              {WORKFLOW_EDGE_CONDITIONS.map((item) => (
                <SelectItem key={item} value={item}>{EDGE_CONDITION_LABELS[item]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => onChange({ ...definition, edges: definition.edges.filter((item) => item.id !== edge.id) })}
          >
            删除路线
          </Button>
          <div className="md:col-span-4 text-xs text-muted-foreground">路线 {index + 1}：系统会自动维护内部连接编号。</div>
        </div>
      ))}
    </div>
  );
}

import type { AgentProfile } from "@ai-novel/shared/types/agent";
import type { MultiAgentTaskConfig } from "@ai-novel/shared/types/Writing-Assistant/multiAgent";
import {
  WORKFLOW_INPUT_POLICIES,
  WORKFLOW_NODE_TYPES,
  WORKFLOW_REVIEW_POLICIES,
  type WorkflowDefinition,
  type WorkflowNodeDefinition,
} from "@ai-novel/shared/types/Writing-Assistant/workflow";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import MultiAgentConfigEditor from "./MultiAgentConfigEditor";
import { WORKFLOW_NODE_TEMPLATES } from "./workflowNodeTemplates";

interface WorkflowNodeListEditorProps {
  agents: AgentProfile[];
  definition: WorkflowDefinition;
  disabled: boolean;
  onChange: (definition: WorkflowDefinition) => void;
}

function createNode(index: number): WorkflowNodeDefinition {
  return {
    id: `step_${index}`,
    name: `新节点 ${index}`,
    type: "llm_task",
    agentId: "planner_agent",
    promptAssetKey: "",
    inputPolicy: "project_brief_only",
    reviewPolicy: "none",
    description: "",
  };
}

function getMultiAgentConfig(node: WorkflowNodeDefinition): Partial<MultiAgentTaskConfig> {
  const metadata = node.metadata && typeof node.metadata === "object" ? node.metadata : {};
  const config = "multiAgentConfig" in metadata && metadata.multiAgentConfig && typeof metadata.multiAgentConfig === "object"
    ? metadata.multiAgentConfig as Record<string, unknown>
    : {};
  return {
    mode: config.mode === "sequential" || config.mode === "parallel_review" ? config.mode : undefined,
    primaryAgentId: typeof config.primaryAgentId === "string" ? config.primaryAgentId : null,
    sequentialAgentIds: Array.isArray(config.sequentialAgentIds) ? config.sequentialAgentIds.filter((item): item is string => typeof item === "string") : [],
    reviewerAgentIds: Array.isArray(config.reviewerAgentIds) ? config.reviewerAgentIds.filter((item): item is string => typeof item === "string") : [],
    aggregatorAgentId: typeof config.aggregatorAgentId === "string" ? config.aggregatorAgentId : null,
  };
}

const NODE_TYPE_LABELS: Record<WorkflowNodeDefinition["type"], string> = {
  llm_task: "创作步骤",
  review_gate: "人工审核",
  multi_agent_task: "多角色协作",
};

const INPUT_POLICY_LABELS: Record<WorkflowNodeDefinition["inputPolicy"], string> = {
  project_brief_only: "仅项目简介",
  idea_plus_project_context: "灵感 + 项目背景",
  world_plus_story_frame: "世界观 + 故事框架",
  full_project_context: "完整项目上下文",
  chapter_context_only: "仅章节上下文",
};

const REVIEW_POLICY_LABELS: Record<WorkflowNodeDefinition["reviewPolicy"], string> = {
  none: "无需审核",
  optional: "可选审核",
  required: "必须审核",
  on_fail: "失败时审核",
};

export default function WorkflowNodeListEditor({
  agents,
  definition,
  disabled,
  onChange,
}: WorkflowNodeListEditorProps) {
  const updateNode = (nodeId: string, updater: (node: WorkflowNodeDefinition) => WorkflowNodeDefinition) => {
    onChange({
      ...definition,
      nodes: definition.nodes.map((node) => (node.id === nodeId ? updater(node) : node)),
    });
  };

  const removeNode = (nodeId: string) => {
    const remainingNodes = definition.nodes.filter((node) => node.id !== nodeId);
    onChange({
      ...definition,
      entryNodeId: definition.entryNodeId === nodeId ? remainingNodes[0]?.id ?? "" : definition.entryNodeId,
      exitNodeIds: (definition.exitNodeIds ?? []).filter((id) => id !== nodeId),
      nodes: remainingNodes,
      edges: definition.edges.filter((edge) => edge.source !== nodeId && edge.target !== nodeId),
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-sm font-medium">节点列表编辑</div>
          <div className="text-xs text-muted-foreground">用表单完成多步骤流程。步骤编号与提示词绑定等内部字段由系统维护。</div>
        </div>
        <div className="flex flex-wrap gap-2">
          {WORKFLOW_NODE_TEMPLATES.map((template) => (
            <Button
              key={template.id}
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              title={template.description}
              onClick={() => onChange({
                ...definition,
                nodes: [...definition.nodes, template.build(definition.nodes.length + 1)],
              })}
            >
              {template.label}
            </Button>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => onChange({
              ...definition,
              nodes: [...definition.nodes, createNode(definition.nodes.length + 1)],
            })}
          >
            空白节点
          </Button>
        </div>
      </div>

      {definition.nodes.map((node, index) => (
        <div key={node.id} className="rounded-lg border p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="font-medium">{index + 1}. {node.name}</div>
              <Badge variant="outline">{NODE_TYPE_LABELS[node.type]}</Badge>
            </div>
            <Button type="button" variant="ghost" size="sm" disabled={disabled || definition.nodes.length <= 1} onClick={() => removeNode(node.id)}>
              删除
            </Button>
          </div>

          <div className="grid gap-3 md:grid-cols-1">
            <Input
              value={node.name}
              disabled={disabled}
              onChange={(event) => updateNode(node.id, (current) => ({ ...current, name: event.target.value }))}
              placeholder="节点名称"
            />
          </div>

          <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <Select
              value={node.type}
              onValueChange={(value) => updateNode(node.id, (current) => {
                const nextType = value as WorkflowNodeDefinition["type"];
                if (nextType === "multi_agent_task") {
                  return {
                    ...current,
                    type: nextType,
                    agentId: null,
                    metadata: {
                      ...(current.metadata ?? {}),
                      multiAgentConfig: getMultiAgentConfig(current).mode
                        ? getMultiAgentConfig(current)
                        : {
                          mode: "parallel_review",
                          primaryAgentId: "writer_agent",
                          reviewerAgentIds: ["critic_agent", "continuity_agent", "style_agent"],
                          aggregatorAgentId: "critic_agent",
                        },
                    },
                  };
                }
                return { ...current, type: nextType };
              })}
              disabled={disabled}
            >
              <SelectTrigger>
                <SelectValue placeholder="节点类型" />
              </SelectTrigger>
              <SelectContent>
                {WORKFLOW_NODE_TYPES.map((item) => (
                  <SelectItem key={item} value={item}>{NODE_TYPE_LABELS[item]}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={node.agentId?.trim() || "__none__"}
              onValueChange={(value) => updateNode(node.id, (current) => ({ ...current, agentId: value === "__none__" ? null : value }))}
              disabled={disabled}
            >
              <SelectTrigger>
                <SelectValue placeholder="绑定角色" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">不绑定角色</SelectItem>
                {agents.map((agent) => (
                  <SelectItem key={agent.id} value={agent.key}>{agent.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={node.inputPolicy}
              onValueChange={(value) => updateNode(node.id, (current) => ({ ...current, inputPolicy: value as WorkflowNodeDefinition["inputPolicy"] }))}
              disabled={disabled}
            >
              <SelectTrigger>
                <SelectValue placeholder="输入策略" />
              </SelectTrigger>
              <SelectContent>
                {WORKFLOW_INPUT_POLICIES.map((item) => (
                  <SelectItem key={item} value={item}>{INPUT_POLICY_LABELS[item]}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={node.reviewPolicy}
              onValueChange={(value) => updateNode(node.id, (current) => ({ ...current, reviewPolicy: value as WorkflowNodeDefinition["reviewPolicy"] }))}
              disabled={disabled}
            >
              <SelectTrigger>
                <SelectValue placeholder="审核策略" />
              </SelectTrigger>
              <SelectContent>
                {WORKFLOW_REVIEW_POLICIES.map((item) => (
                  <SelectItem key={item} value={item}>{REVIEW_POLICY_LABELS[item]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="mt-3 rounded-md border bg-muted/20 p-3 text-xs text-muted-foreground">
            当前执行角色：{agents.find((agent) => agent.key === node.agentId)?.name || "未绑定"}。如果你要针对这个节点单独调整提示词，可以在下方高级提示词设置里填写。
          </div>

          <textarea
            value={node.description ?? ""}
            disabled={disabled}
            onChange={(event) => updateNode(node.id, (current) => ({ ...current, description: event.target.value || null }))}
            className="mt-3 min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            placeholder="描述该节点在流程中的职责和输出目标。"
          />

          <details className="mt-3 rounded-lg border bg-muted/10 p-4">
            <summary className="cursor-pointer text-sm font-medium">高级提示词设置</summary>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <Input
                value={node.promptAssetKey ?? ""}
                disabled={disabled}
                onChange={(event) => updateNode(node.id, (current) => ({ ...current, promptAssetKey: event.target.value || null }))}
                placeholder="提示词入口，例如 workflow.idea_refine@v1"
              />
              <Input
                value={node.promptBindingId ?? ""}
                disabled={disabled}
                onChange={(event) => updateNode(node.id, (current) => ({ ...current, promptBindingId: event.target.value || null }))}
                placeholder="提示词绑定编号，可绑定到更具体的节点提示词"
              />
            </div>
            <div className="mt-3 text-xs text-muted-foreground">
              如果你希望由界面化方式维护提示词，建议到提示词页面创建提示词，再绑定到对应角色或流程节点。
            </div>
          </details>

          {node.type === "multi_agent_task" ? (
            <MultiAgentConfigEditor
              agents={agents}
              value={getMultiAgentConfig(node)}
              disabled={disabled}
              onChange={(value) => updateNode(node.id, (current) => ({
                ...current,
                agentId: null,
                metadata: {
                  ...(current.metadata ?? {}),
                  multiAgentConfig: value,
                },
              }))}
            />
          ) : null}
        </div>
      ))}
    </div>
  );
}

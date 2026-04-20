import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AgentProfile, AgentProfileNodeType } from "@ai-novel/shared/types/agent";
import {
  createWritingAssistantAgent,
  updateWritingAssistantAgent,
} from "@/api/writingAssistant";
import { queryKeys } from "@/api/queryKeys";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { confirmDiscardChanges } from "./confirmDiscardChanges";
import WritingAssistantActionNotes from "./WritingAssistantActionNotes";
import WritingAssistantGuideCard from "./WritingAssistantGuideCard";

interface AgentsPanelProps {
  agents: AgentProfile[];
}

interface AgentDraftState {
  id?: string;
  key: string;
  name: string;
  role: string;
  description: string;
  defaultModelRoute: string;
  defaultPromptAssetKey: string;
  allowedNodeTypes: AgentProfileNodeType[];
  toolCapabilitiesText: string;
  isActive: boolean;
  isNew: boolean;
}

const NODE_TYPES: AgentProfileNodeType[] = ["llm_task", "review_gate", "multi_agent_task"];
const NODE_TYPE_LABELS: Record<AgentProfileNodeType, string> = {
  llm_task: "创作步骤",
  review_gate: "人工审核",
  multi_agent_task: "多角色协作",
};
const AGENT_PRESETS: Array<{
  label: string;
  role: string;
  name: string;
  description: string;
  defaultModelRoute: string;
  defaultPromptAssetKey: string;
  allowedNodeTypes: AgentProfileNodeType[];
  toolCapabilitiesText: string;
}> = [
  {
    label: "规划角色",
    role: "planner",
    name: "规划代理",
    description: "负责拆解创作目标、组织写作步骤，并输出适合后续节点继续执行的结构化计划。",
    defaultModelRoute: "planner",
    defaultPromptAssetKey: "workflow.agent.planner@v1",
    allowedNodeTypes: ["llm_task", "multi_agent_task"],
    toolCapabilitiesText: "workflow.plan, workflow.route",
  },
  {
    label: "写作角色",
    role: "writer",
    name: "写作代理",
    description: "负责根据世界观、角色和章节目标产出正文草稿或修复稿。",
    defaultModelRoute: "writer",
    defaultPromptAssetKey: "workflow.agent.writer@v1",
    allowedNodeTypes: ["llm_task", "multi_agent_task"],
    toolCapabilitiesText: "workflow.write, workflow.rewrite",
  },
  {
    label: "审阅角色",
    role: "critic",
    name: "审阅代理",
    description: "负责发现逻辑、风格和连续性问题，并给出可执行修复建议。",
    defaultModelRoute: "reviewer",
    defaultPromptAssetKey: "workflow.agent.critic@v1",
    allowedNodeTypes: ["review_gate", "multi_agent_task"],
    toolCapabilitiesText: "workflow.review, workflow.score",
  },
];

function buildDraft(agent?: AgentProfile | null): AgentDraftState {
  return {
    id: agent?.id,
    key: agent?.key ?? "",
    name: agent?.name ?? "",
    role: agent?.role ?? "",
    description: agent?.description ?? "",
    defaultModelRoute: agent?.defaultModelRoute ?? "planner",
    defaultPromptAssetKey: agent?.defaultPromptAssetKey ?? "",
    allowedNodeTypes: agent?.allowedNodeTypes ?? ["llm_task"],
    toolCapabilitiesText: (agent?.toolCapabilities ?? []).join(", "),
    isActive: agent?.isActive ?? true,
    isNew: !agent,
  };
}

function parseCsv(value: string): string[] {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

function serializeAgentDraft(draft: AgentDraftState): string {
  return JSON.stringify({
    id: draft.id ?? null,
    key: draft.key,
    name: draft.name,
    role: draft.role,
    description: draft.description,
    defaultModelRoute: draft.defaultModelRoute,
    defaultPromptAssetKey: draft.defaultPromptAssetKey,
    allowedNodeTypes: draft.allowedNodeTypes,
    toolCapabilitiesText: draft.toolCapabilitiesText,
    isActive: draft.isActive,
    isNew: draft.isNew,
  });
}

export default function AgentsPanel({ agents }: AgentsPanelProps) {
  const queryClient = useQueryClient();
  const [selectedAgentId, setSelectedAgentId] = useState("");
  const [suppressAutoSelect, setSuppressAutoSelect] = useState(false);
  const [draft, setDraft] = useState<AgentDraftState>(() => buildDraft());
  const [savedDraftSnapshot, setSavedDraftSnapshot] = useState(() => serializeAgentDraft(buildDraft()));

  useEffect(() => {
    if (!suppressAutoSelect && !selectedAgentId && agents[0]) {
      setSelectedAgentId(agents[0].id);
    }
  }, [agents, selectedAgentId, suppressAutoSelect]);

  useEffect(() => {
    const selected = agents.find((agent) => agent.id === selectedAgentId);
    if (selected) {
      const nextDraft = buildDraft(selected);
      setDraft(nextDraft);
      setSavedDraftSnapshot(serializeAgentDraft(nextDraft));
    }
  }, [agents, selectedAgentId]);

  const isDraftDirty = useMemo(() => serializeAgentDraft(draft) !== savedDraftSnapshot, [draft, savedDraftSnapshot]);

  const applyDraft = (nextDraft: AgentDraftState) => {
    setDraft(nextDraft);
    setSavedDraftSnapshot(serializeAgentDraft(nextDraft));
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        key: draft.key.trim(),
        name: draft.name.trim(),
        role: draft.role.trim(),
        description: draft.description.trim(),
        defaultModelRoute: draft.defaultModelRoute.trim(),
        defaultPromptAssetKey: draft.defaultPromptAssetKey.trim() || undefined,
        allowedNodeTypes: draft.allowedNodeTypes,
        toolCapabilities: parseCsv(draft.toolCapabilitiesText),
      };

      if (draft.isNew) {
        return createWritingAssistantAgent(payload);
      }

      if (!draft.id) {
        throw new Error("缺少角色编号，无法更新。");
      }

      return updateWritingAssistantAgent(draft.id, {
        name: payload.name,
        role: payload.role,
        description: payload.description,
        defaultModelRoute: payload.defaultModelRoute,
        defaultPromptAssetKey: draft.defaultPromptAssetKey.trim() || null,
        allowedNodeTypes: payload.allowedNodeTypes,
        toolCapabilities: payload.toolCapabilities,
        isActive: draft.isActive,
      });
    },
    onSuccess: async (response) => {
      const nextAgent = response.data;
      if (!nextAgent) {
        return;
      }
      toast.success(draft.isNew ? "角色已创建。" : "角色已更新。");
      setSuppressAutoSelect(false);
      setSelectedAgentId(nextAgent.id);
      applyDraft(buildDraft(nextAgent));
      await queryClient.invalidateQueries({ queryKey: queryKeys.writingAssistant.agents });
    },
  });

  return (
    <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg">角色列表</CardTitle>
              <CardDescription>支持查看系统角色，也支持新增与更新自定义角色。</CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (!confirmDiscardChanges(isDraftDirty, "新建角色")) {
                  return;
                }
                setSuppressAutoSelect(true);
                setSelectedAgentId("");
                applyDraft(buildDraft());
              }}
            >
              新建
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {agents.map((agent) => {
            const isSelected = selectedAgentId === agent.id && !draft.isNew;
            return (
              <button
                key={agent.id}
                type="button"
                onClick={() => {
                  if (!confirmDiscardChanges(isDraftDirty, "切换角色")) {
                    return;
                  }
                  setSuppressAutoSelect(false);
                  setSelectedAgentId(agent.id);
                }}
                className={`w-full rounded-lg border p-4 text-left transition-colors ${
                  isSelected ? "border-primary bg-primary/5" : "hover:bg-muted/40"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <div className="font-medium">{agent.name}</div>
                  <Badge variant={agent.isSystem ? "secondary" : "outline"}>
                    {agent.isSystem ? "系统内置" : "自定义"}
                  </Badge>
                  {!agent.isActive ? <Badge variant="destructive">已停用</Badge> : null}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">{agent.key}</div>
                <div className="mt-2 text-sm text-muted-foreground">{agent.description}</div>
              </button>
            );
          })}
        </CardContent>
      </Card>

      <div className="space-y-4">
        <WritingAssistantGuideCard
          title="角色页怎么用"
          description="这里管理的是“谁来做这件事”，不是具体提示词文案。先定义职责，再绑定默认提示词。"
          items={[
            {
              title: "先选一个职责清晰的角色",
              description: "比如规划、写作、审阅，不要让一个角色同时承担过多互相冲突的任务。",
            },
            {
              title: "再限制可执行节点类型",
              description: "可执行节点类型能避免把审校角色错绑到纯写作节点上。",
            },
            {
              title: "最后补默认提示词和能力标签",
              description: "默认提示词是兜底入口，能力标签方便后续前端筛选和工作流引用。",
            },
          ]}
        />

        <Card>
        <CardHeader>
          <CardTitle className="text-lg">{draft.isNew ? "新角色" : draft.name || "角色编辑器"}</CardTitle>
          <CardDescription>节点类型和默认提示词入口都从这里配置，避免把角色说明写死在服务代码里。</CardDescription>
          <div className={`text-sm ${isDraftDirty ? "text-amber-700" : "text-emerald-700"}`}>
            {isDraftDirty ? "当前角色有未保存修改。" : "当前角色已保存。"}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <WritingAssistantActionNotes
            notes={[
              { label: "新建", description: "开始一个新的角色档案，不会覆盖现有角色。" },
              { label: "创建/更新角色", description: "保存当前角色配置，供工作流节点引用。" },
              { label: "重置", description: "恢复到当前选中角色的最近一次保存状态。" },
              { label: "激活状态", description: "关闭后资料仍保留，但默认不参与活跃工作流配置。" },
            ]}
          />

          <div className="space-y-2">
            <div className="text-sm font-medium">快速预设</div>
            <div className="flex flex-wrap gap-2">
              {AGENT_PRESETS.map((preset) => (
                <Button
                  key={preset.label}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDraft((current) => ({
                    ...current,
                    role: preset.role,
                    name: current.name || preset.name,
                    description: preset.description,
                    defaultModelRoute: preset.defaultModelRoute,
                    defaultPromptAssetKey: preset.defaultPromptAssetKey,
                    allowedNodeTypes: preset.allowedNodeTypes,
                    toolCapabilitiesText: preset.toolCapabilitiesText,
                  }))}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
            <div className="text-sm text-muted-foreground">
              预设会帮你填入一套常见角色配置，适合从 0 开始创建自定义角色。
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <div className="text-sm font-medium">内部标识</div>
              <Input
                value={draft.key}
                onChange={(event) => setDraft((current) => ({ ...current, key: event.target.value }))}
                placeholder="例如 custom_editor_agent"
                disabled={!draft.isNew}
              />
            </div>
            <div className="space-y-2">
              <div className="text-sm font-medium">名称</div>
              <Input
                value={draft.name}
                onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
                placeholder="例如 审校修复代理"
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <div className="text-sm font-medium">角色代号</div>
              <Input
                value={draft.role}
                onChange={(event) => setDraft((current) => ({ ...current, role: event.target.value }))}
                placeholder="例如 critic"
              />
            </div>
            <div className="space-y-2">
              <div className="text-sm font-medium">默认模型路由</div>
              <Input
                value={draft.defaultModelRoute}
                onChange={(event) => setDraft((current) => ({ ...current, defaultModelRoute: event.target.value }))}
                placeholder="例如 planner"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-sm font-medium">描述</div>
            <textarea
              value={draft.description}
              onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))}
              className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              placeholder="描述这个角色在工作流中的职责、边界和擅长处理的任务。"
            />
          </div>

          <div className="space-y-2">
            <div className="text-sm font-medium">默认提示词入口</div>
            <Input
              value={draft.defaultPromptAssetKey}
              onChange={(event) => setDraft((current) => ({ ...current, defaultPromptAssetKey: event.target.value }))}
              placeholder="例如 workflow.agent.writer@v1"
            />
            <div className="text-sm text-muted-foreground">
              这是该角色的默认提示词入口。节点没有显式指定提示词时，会优先回退到这里。
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-sm font-medium">可执行节点类型</div>
            <div className="flex flex-wrap gap-2">
              {NODE_TYPES.map((nodeType) => {
                const active = draft.allowedNodeTypes.includes(nodeType);
                return (
                  <Button
                    key={nodeType}
                    type="button"
                    variant={active ? "default" : "outline"}
                    size="sm"
                    onClick={() => setDraft((current) => {
                      const exists = current.allowedNodeTypes.includes(nodeType);
                      return {
                        ...current,
                        allowedNodeTypes: exists
                          ? current.allowedNodeTypes.filter((item) => item !== nodeType)
                          : [...current.allowedNodeTypes, nodeType],
                      };
                    })}
                  >
                    {NODE_TYPE_LABELS[nodeType]}
                  </Button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-sm font-medium">能力标签</div>
            <Input
              value={draft.toolCapabilitiesText}
              onChange={(event) => setDraft((current) => ({ ...current, toolCapabilitiesText: event.target.value }))}
              placeholder="逗号分隔，例如 workflow.review, workflow.rewrite"
            />
            <div className="text-sm text-muted-foreground">
              能力标签目前主要用于表达职责范围，后续也可用于前端筛选和推荐绑定。
            </div>
          </div>

          {!draft.isNew ? (
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <div className="text-sm font-medium">激活状态</div>
                <div className="text-xs text-muted-foreground">关闭后仍保留资料，但不会作为活跃角色使用。</div>
              </div>
              <Switch
                checked={draft.isActive}
                onCheckedChange={(checked) => setDraft((current) => ({ ...current, isActive: checked }))}
              />
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending || draft.allowedNodeTypes.length === 0}>
              {saveMutation.isPending ? "保存中..." : draft.isNew ? "创建角色" : "更新角色"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => applyDraft(buildDraft(agents.find((agent) => agent.id === selectedAgentId) ?? null))}
            >
              重置
            </Button>
          </div>
        </CardContent>
      </Card>
      </div>
    </div>
  );
}

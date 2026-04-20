import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AgentProfile, UpdateAgentProfileRequest } from "@ai-novel/shared/types/agent";
import type { PromptTemplate } from "@ai-novel/shared/types/Writing-Assistant/prompting";
import type { WorkflowRunDetail, WorkflowTemplateSummary } from "@ai-novel/shared/types/Writing-Assistant/workflow";
import {
  bindWritingAssistantPrompt,
  createWritingAssistantPrompt,
  createWritingAssistantRun,
  createWritingAssistantWorkflow,
  getWritingAssistantWorkflow,
  listWritingAssistantPromptBindings,
  publishWritingAssistantWorkflow,
  updateWritingAssistantAgent,
  updateWritingAssistantPrompt,
  updateWritingAssistantWorkflow,
} from "@/api/writingAssistant";
import type { ApiHttpError } from "@/api/client";
import { queryKeys } from "@/api/queryKeys";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { confirmDiscardChanges } from "./confirmDiscardChanges";
import type { PromptDraftState } from "./promptPanelState";
import { buildPromptDraft, serializePromptDraft } from "./promptPanelState";
import { suggestAvailablePromptKey } from "./promptKeyUtils";
import {
  buildDraftState,
  cloneDraftState,
  createWorkflowKeySeed,
  parseTags,
  serializeWorkflowDraft,
  stringifyPretty,
  syncDefinitionMeta,
  type WorkflowDraftState,
} from "./workflowEditorState";
import WorkflowAgentPromptEditor, { type BuilderAgentFormState } from "./WorkflowAgentPromptEditor";
import WorkflowAgentSequenceEditor from "./WorkflowAgentSequenceEditor";
import WritingAssistantGuideCard from "./WritingAssistantGuideCard";
import {
  buildWorkflowRunInput,
  createPromptKeySeed,
  extractReadableWorkflowOutput,
  syncWorkflowLinearFlow,
} from "./workflowBuilderHelpers";

interface WorkflowBuilderWorkbenchProps {
  templates: WorkflowTemplateSummary[];
  agents: AgentProfile[];
  prompts: PromptTemplate[];
  initialTemplateId?: string;
  onOpenRun: (runId: string) => void;
}

const BUILDER_MODULES = [
  { id: "input", index: "01", title: "输入模块", description: "输入故事概括、大纲或想法" },
  { id: "agents", index: "02", title: "角色模块", description: "安排角色数量与协作顺序" },
  { id: "prompts", index: "03", title: "提示词模块", description: "修改角色身份和提示词" },
  { id: "output", index: "04", title: "输出模块", description: "运行并查看多角色生成结果" },
] as const;

function buildAgentForm(agent?: AgentProfile | null): BuilderAgentFormState {
  return {
    name: agent?.name ?? "",
    role: agent?.role ?? "",
    description: agent?.description ?? "",
    defaultModelRoute: agent?.defaultModelRoute ?? "",
    defaultPromptAssetKey: agent?.defaultPromptAssetKey ?? "",
  };
}

export default function WorkflowBuilderWorkbench({
  templates,
  agents,
  prompts,
  initialTemplateId,
  onOpenRun,
}: WorkflowBuilderWorkbenchProps) {
  const queryClient = useQueryClient();
  const inputSectionRef = useRef<HTMLDivElement | null>(null);
  const agentsSectionRef = useRef<HTMLDivElement | null>(null);
  const promptsSectionRef = useRef<HTMLDivElement | null>(null);
  const outputSectionRef = useRef<HTMLDivElement | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState(initialTemplateId ?? "");
  const [suppressAutoSelect, setSuppressAutoSelect] = useState(false);
  const [draft, setDraft] = useState<WorkflowDraftState>(() => buildDraftState());
  const [savedDraftSnapshot, setSavedDraftSnapshot] = useState(() => serializeWorkflowDraft(buildDraftState()));
  const [selectedNodeId, setSelectedNodeId] = useState("");
  const [selectedAgentKey, setSelectedAgentKey] = useState("");
  const [agentForm, setAgentForm] = useState<BuilderAgentFormState>(() => buildAgentForm());
  const [storyInput, setStoryInput] = useState("一个现代社畜穿进修仙宗门，发现自己只能靠记账变强。");
  const [runtimePromptOverride, setRuntimePromptOverride] = useState("保留长篇连载感，强调人物目标与冲突推进。");
  const [latestRunDetail, setLatestRunDetail] = useState<WorkflowRunDetail | null>(null);
  const [selectedPromptId, setSelectedPromptId] = useState("");
  const [promptDraft, setPromptDraft] = useState<PromptDraftState>(() => buildPromptDraft());
  const [savedPromptSnapshot, setSavedPromptSnapshot] = useState(() => serializePromptDraft(buildPromptDraft()));

  useEffect(() => {
    if (initialTemplateId) {
      setSelectedTemplateId(initialTemplateId);
      setSuppressAutoSelect(false);
    }
  }, [initialTemplateId]);

  useEffect(() => {
    if (!suppressAutoSelect && !selectedTemplateId && templates[0]) {
      setSelectedTemplateId(initialTemplateId ?? templates[0].id);
    }
  }, [initialTemplateId, selectedTemplateId, suppressAutoSelect, templates]);

  const selectedTemplateQuery = useQuery({
    queryKey: queryKeys.writingAssistant.workflowDetail(selectedTemplateId || "idle"),
    queryFn: () => getWritingAssistantWorkflow(selectedTemplateId),
    enabled: Boolean(selectedTemplateId),
  });

  useEffect(() => {
    if (selectedTemplateQuery.data?.data) {
      const nextDraft = buildDraftState(selectedTemplateQuery.data.data);
      setDraft(nextDraft);
      setSavedDraftSnapshot(serializeWorkflowDraft(nextDraft));
      setSelectedNodeId(nextDraft.definition.nodes[0]?.id ?? "");
    }
  }, [selectedTemplateQuery.data?.data]);

  useEffect(() => {
    if (!draft.definition.nodes.length) {
      setSelectedNodeId("");
      return;
    }
    if (!draft.definition.nodes.some((node) => node.id === selectedNodeId)) {
      setSelectedNodeId(draft.definition.nodes[0]?.id ?? "");
    }
  }, [draft.definition.nodes, selectedNodeId]);

  const selectedNode = useMemo(() => (
    draft.definition.nodes.find((node) => node.id === selectedNodeId) ?? draft.definition.nodes[0] ?? null
  ), [draft.definition.nodes, selectedNodeId]);

  useEffect(() => {
    if (selectedNode?.agentId) {
      setSelectedAgentKey(selectedNode.agentId);
    }
  }, [selectedNode?.agentId]);

  const selectedAgent = useMemo(() => (
    agents.find((agent) => agent.key === selectedAgentKey) ?? null
  ), [agents, selectedAgentKey]);

  useEffect(() => {
    setAgentForm(buildAgentForm(selectedAgent));
  }, [selectedAgent]);

  useEffect(() => {
    const shouldAutoSelectPrompt = !selectedPromptId
      && promptDraft.isNew
      && !promptDraft.name
      && !promptDraft.key
      && !promptDraft.description
      && !promptDraft.content;
    if (!shouldAutoSelectPrompt || !prompts[0]) {
      return;
    }
    if (!selectedPromptId && prompts[0]) {
      const nextDraft = buildPromptDraft(prompts[0]);
      setSelectedPromptId(prompts[0].id);
      setPromptDraft(nextDraft);
      setSavedPromptSnapshot(serializePromptDraft(nextDraft));
    }
  }, [promptDraft.content, promptDraft.description, promptDraft.isNew, promptDraft.key, promptDraft.name, prompts, selectedPromptId]);

  const promptBindingsQuery = useQuery({
    queryKey: queryKeys.writingAssistant.promptBindings(selectedPromptId || "idle"),
    queryFn: () => listWritingAssistantPromptBindings(selectedPromptId),
    enabled: Boolean(selectedPromptId),
  });

  const isDraftDirty = useMemo(() => serializeWorkflowDraft(draft) !== savedDraftSnapshot, [draft, savedDraftSnapshot]);
  const isPromptDirty = useMemo(() => serializePromptDraft(promptDraft) !== savedPromptSnapshot, [promptDraft, savedPromptSnapshot]);
  const isReadOnly = draft.isSystem && !draft.isNew;

  const setDefinition = (definition: WorkflowDraftState["definition"]) => {
    const synced = syncDefinitionMeta(syncWorkflowLinearFlow(definition), draft);
    setDraft((current) => ({
      ...current,
      definition: synced,
      definitionText: stringifyPretty(synced),
      isDefinitionTextValid: true,
    }));
  };

  const persistDraft = async (): Promise<string> => {
    if (!draft.name.trim()) {
      throw new Error("请先填写流程名称。");
    }

    const definition = syncDefinitionMeta(syncWorkflowLinearFlow(draft.definition), draft);
    const payload = {
      key: draft.key.trim() || `${createWorkflowKeySeed(draft.name)}_${Date.now().toString(36).slice(-6)}`,
      name: draft.name.trim(),
      description: draft.description.trim() || undefined,
      tags: parseTags(draft.tagsText),
      definition,
    };

    const response = !draft.isNew && draft.id
      ? await updateWritingAssistantWorkflow(draft.id, {
        name: payload.name,
        description: payload.description ?? null,
        tags: payload.tags,
        definition: payload.definition,
      })
      : await createWritingAssistantWorkflow(payload);

    const nextTemplate = response.data;
    if (!nextTemplate) {
      throw new Error("保存流程失败，请稍后再试。");
    }

    const nextDraft = buildDraftState(nextTemplate);
    setDraft(nextDraft);
    setSavedDraftSnapshot(serializeWorkflowDraft(nextDraft));
    setSelectedTemplateId(nextTemplate.id);
    await queryClient.invalidateQueries({ queryKey: queryKeys.writingAssistant.workflows });
    await queryClient.invalidateQueries({ queryKey: queryKeys.writingAssistant.workflowDetail(nextTemplate.id) });
    return nextTemplate.id;
  };

  const saveWorkflowMutation = useMutation({
    mutationFn: persistDraft,
    onSuccess: () => {
      toast.success(draft.isNew ? "流程草稿已创建。" : "流程草稿已更新。");
    },
  });

  const publishMutation = useMutation({
    mutationFn: async () => {
      const templateId = draft.id ?? await persistDraft();
      return publishWritingAssistantWorkflow(templateId, {});
    },
    onSuccess: async (response) => {
      toast.success("流程已发布，可以在“可直接使用的流程”页直接运行。");
      if (response.data?.id) {
        await queryClient.invalidateQueries({ queryKey: queryKeys.writingAssistant.workflows });
        await queryClient.invalidateQueries({ queryKey: queryKeys.writingAssistant.workflowDetail(response.data.id) });
      }
    },
  });

  const runMutation = useMutation({
    mutationFn: async () => {
      const templateId = (!draft.id || isDraftDirty) ? await persistDraft() : selectedTemplateId;
      if (!templateId) {
        throw new Error("请先保存流程，再运行。");
      }
      return createWritingAssistantRun({
        templateId,
        input: buildWorkflowRunInput(storyInput),
        runtimePromptOverride: runtimePromptOverride.trim() || undefined,
      });
    },
    onSuccess: (response) => {
      if (!response.data) {
        return;
      }
      setLatestRunDetail(response.data);
      toast.success("流程已开始运行，下方会显示最新输出。");
    },
  });

  const saveAgentMutation = useMutation({
    mutationFn: async () => {
      if (!selectedAgent) {
        throw new Error("请先选择一个角色。");
      }
      const payload: UpdateAgentProfileRequest = {
        name: agentForm.name.trim(),
        role: agentForm.role.trim(),
        description: agentForm.description.trim(),
        defaultModelRoute: agentForm.defaultModelRoute.trim(),
        defaultPromptAssetKey: agentForm.defaultPromptAssetKey.trim() || null,
      };
      return updateWritingAssistantAgent(selectedAgent.id, payload);
    },
    onSuccess: async () => {
      toast.success("角色信息已更新。");
      await queryClient.invalidateQueries({ queryKey: queryKeys.writingAssistant.agents });
    },
  });

  const savePromptMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        key: promptDraft.key.trim() || `${createPromptKeySeed(promptDraft.name || selectedAgent?.name || "agent")}@v1`,
        name: promptDraft.name.trim() || `${selectedAgent?.name || "当前角色"} 专属提示词`,
        description: promptDraft.description.trim() || undefined,
        content: promptDraft.content.trim(),
        status: promptDraft.status,
      };

      if (promptDraft.isNew) {
        return createWritingAssistantPrompt(payload, { silentErrorStatuses: [409] });
      }

      if (!promptDraft.id) {
        throw new Error("缺少提示词编号，无法更新。");
      }

      return updateWritingAssistantPrompt(promptDraft.id, {
        name: payload.name,
        description: payload.description ?? null,
        content: payload.content,
        status: payload.status,
      });
    },
    onSuccess: async (response) => {
      const nextPrompt = response.data;
      if (!nextPrompt) {
        return;
      }
      const nextDraft = buildPromptDraft(nextPrompt);
      setSelectedPromptId(nextPrompt.id);
      setPromptDraft(nextDraft);
      setSavedPromptSnapshot(serializePromptDraft(nextDraft));
      toast.success(promptDraft.isNew ? "提示词已创建。" : "提示词已更新。");
      await queryClient.invalidateQueries({ queryKey: queryKeys.writingAssistant.prompts });
      await queryClient.invalidateQueries({ queryKey: queryKeys.writingAssistant.promptBindings(nextPrompt.id) });
    },
    onError: (error) => {
      const httpError = error as ApiHttpError;
      if (promptDraft.isNew && httpError.status === 409) {
        const currentKey = promptDraft.key.trim()
          || `${createPromptKeySeed(promptDraft.name || selectedAgent?.name || "agent")}@v1`;
        const suggestedKey = suggestAvailablePromptKey(prompts, currentKey);
        setPromptDraft((current) => ({ ...current, key: suggestedKey }));
        toast.error("Prompt key 已冲突，已自动推荐一个可用 key。", {
          description: `建议改用 ${suggestedKey}`,
        });
        return;
      }
      toast.error(error instanceof Error ? error.message : "提示词保存失败。");
    },
  });

  const bindPromptMutation = useMutation({
    mutationFn: async () => {
      if (!selectedAgent) {
        throw new Error("请先选择一个角色，再绑定提示词。");
      }
      if (!selectedPromptId) {
        throw new Error("请先保存提示词，再绑定到角色。");
      }
      const existingBinding = (promptBindingsQuery.data?.data ?? []).find((binding) => (
        binding.targetType === "agent" && binding.targetId === selectedAgent.id
      ));
      if (existingBinding?.enabled) {
        throw new Error("当前提示词已经绑定到这个角色。");
      }
      if (existingBinding && !existingBinding.enabled) {
        throw new Error("当前提示词已有停用绑定，请到原绑定列表中重新启用。");
      }
      return bindWritingAssistantPrompt(selectedPromptId, {
        targetType: "agent",
        targetId: selectedAgent.id,
        enabled: true,
        priority: 100,
      });
    },
    onSuccess: async () => {
      toast.success("提示词已绑定到当前角色。");
      if (selectedPromptId) {
        await queryClient.invalidateQueries({ queryKey: queryKeys.writingAssistant.promptBindings(selectedPromptId) });
      }
    },
  });

  const readableOutput = extractReadableWorkflowOutput(latestRunDetail);
  const uniqueAgentCount = useMemo(() => (
    new Set(draft.definition.nodes.map((node) => node.agentId).filter(Boolean)).size
  ), [draft.definition.nodes]);
  const selectedStepIndex = useMemo(() => (
    Math.max(draft.definition.nodes.findIndex((node) => node.id === selectedNode?.id), 0)
  ), [draft.definition.nodes, selectedNode?.id]);
  const outputStatusLabel = latestRunDetail?.run.status === "completed"
    ? "已生成"
    : latestRunDetail?.run.status === "failed"
      ? "生成失败"
      : latestRunDetail?.run.status === "waiting_review"
        ? "等待审核"
        : latestRunDetail?.run.status === "running"
        ? "生成中"
          : "尚未开始";
  const sectionRefs = {
    input: inputSectionRef,
    agents: agentsSectionRef,
    prompts: promptsSectionRef,
    output: outputSectionRef,
  } as const;

  const scrollToModule = (moduleId: (typeof BUILDER_MODULES)[number]["id"]) => {
    sectionRefs[moduleId].current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden border-slate-200 bg-[linear-gradient(135deg,rgba(255,252,246,0.98),rgba(242,248,255,0.98))]">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg">流程列表</CardTitle>
              <CardDescription>横向选择已有流程，顶部切换，下面直接继续搭建。</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span>当前流程：</span>
              <span className="font-medium text-foreground">{draft.name || "新流程草稿"}</span>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (!confirmDiscardChanges(isDraftDirty, "新建流程")) {
                  return;
                }
                setSuppressAutoSelect(true);
                setSelectedTemplateId("");
                const nextDraft = buildDraftState();
                setDraft(nextDraft);
                setSavedDraftSnapshot(serializeWorkflowDraft(nextDraft));
                setSelectedNodeId(nextDraft.definition.nodes[0]?.id ?? "");
              }}
            >
              新建流程
            </Button>
            <div className="flex items-center text-xs text-muted-foreground">
              左右浏览不同流程，选中后会在下方工作台直接展开编辑。
            </div>
          </div>

          <div className="overflow-x-auto pb-2">
            <div className="flex min-w-max gap-3">
              {templates.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => {
                    if (!confirmDiscardChanges(isDraftDirty, "切换流程")) {
                      return;
                    }
                    setSuppressAutoSelect(false);
                    setSelectedTemplateId(template.id);
                  }}
                  className={`w-[280px] rounded-2xl border p-4 text-left transition-colors ${
                    selectedTemplateId === template.id && !draft.isNew
                      ? "border-primary bg-white shadow-sm ring-2 ring-primary/15"
                      : "bg-white/75 hover:bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="font-medium">{template.name}</div>
                    <Badge variant={template.status === "published" ? "secondary" : "outline"}>
                      {template.status === "published" ? "可直接使用" : "搭建中"}
                    </Badge>
                  </div>
                  <div className="mt-2 line-clamp-2 text-sm text-muted-foreground">
                    {template.description || "暂无说明"}
                  </div>
                  <div className="mt-3 text-xs text-muted-foreground">
                    {selectedTemplateId === template.id && !draft.isNew ? "当前正在编辑" : "点击切换到此流程"}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(320px,0.9fr)]">
        <Card className="overflow-hidden border-slate-200 bg-[linear-gradient(135deg,rgba(255,248,236,0.96),rgba(239,246,255,0.96))]">
          <CardHeader className="space-y-4">
            <div className="space-y-2">
              <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">当前流程主卡</div>
              <CardTitle className="text-2xl">{draft.isNew ? "从一条新流程开始" : draft.name || "流程搭建台"}</CardTitle>
              <CardDescription className="max-w-3xl text-sm">
                把输入、角色编排、提示词和输出收在一条工作线上。你现在可以直接在这页完成从想法输入到多角色生成的完整闭环。
              </CardDescription>
            </div>

            <div className="grid gap-3 md:grid-cols-4">
              <div className="rounded-2xl border bg-white/70 p-4">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">流程步骤</div>
                <div className="mt-2 text-2xl font-semibold">{draft.definition.nodes.length}</div>
              </div>
              <div className="rounded-2xl border bg-white/70 p-4">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">参与角色</div>
                <div className="mt-2 text-2xl font-semibold">{uniqueAgentCount}</div>
              </div>
              <div className="rounded-2xl border bg-white/70 p-4">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">当前编辑</div>
                <div className="mt-2 text-sm font-semibold">{selectedNode?.name || "请选择步骤"}</div>
              </div>
              <div className="rounded-2xl border bg-white/70 p-4">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">输出状态</div>
                <div className="mt-2 text-sm font-semibold">{outputStatusLabel}</div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {!draft.isNew ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    if (!confirmDiscardChanges(isDraftDirty, "复制为草稿")) {
                      return;
                    }
                    setSuppressAutoSelect(true);
                    const nextDraft = cloneDraftState(draft);
                    setDraft(nextDraft);
                    setSavedDraftSnapshot(serializeWorkflowDraft(nextDraft));
                  }}
                >
                  复制为草稿
                </Button>
              ) : null}
              <Button type="button" variant="outline" onClick={() => {
                const selectedTemplate = selectedTemplateQuery.data?.data ?? null;
                const nextDraft = buildDraftState(selectedTemplate);
                setDraft(nextDraft);
                setSavedDraftSnapshot(serializeWorkflowDraft(nextDraft));
              }}>
                重置
              </Button>
              <Button type="button" onClick={() => saveWorkflowMutation.mutate()} disabled={saveWorkflowMutation.isPending || isReadOnly}>
                {saveWorkflowMutation.isPending ? "保存中..." : "保存流程"}
              </Button>
              <Button type="button" variant="secondary" onClick={() => publishMutation.mutate()} disabled={publishMutation.isPending || isReadOnly}>
                {publishMutation.isPending ? "发布中..." : "发布为可直接使用"}
              </Button>
            </div>

            <div className={`text-sm ${isDraftDirty ? "text-amber-700" : "text-emerald-700"}`}>
              {isDraftDirty ? "当前流程还有未保存修改。" : "当前流程已保存，可以继续试跑。"}
            </div>
          </CardHeader>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle className="text-lg">模块导航</CardTitle>
            <CardDescription>点击任意模块即可快速跳转到对应工作区，减少上下滚动寻找区域的时间。</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {BUILDER_MODULES.map((module, index) => {
              const isActive = index === 0
                || (index === 1 && Boolean(selectedNode))
                || (index === 2 && Boolean(selectedAgent))
                || (index === 3 && Boolean(latestRunDetail));
              return (
                <button
                  key={module.id}
                  type="button"
                  onClick={() => scrollToModule(module.id)}
                  className={`rounded-2xl border p-4 text-left transition-colors ${
                    isActive ? "border-primary bg-primary/5 hover:bg-primary/10" : "bg-background hover:bg-muted/40"
                  }`}
                >
                  <div className="text-xs font-semibold tracking-[0.18em] text-muted-foreground">{module.index}</div>
                  <div className="mt-2 text-base font-semibold">{module.title}</div>
                  <div className="mt-1 text-sm text-muted-foreground">{module.description}</div>
                </button>
              );
            })}
          </CardContent>
        </Card>
      </div>

      <WritingAssistantGuideCard
        title="搭建页说明"
        description="这页围绕一条流程来工作：先输入需求，再安排角色顺序，接着修改提示词和角色身份，最后直接查看输出。"
        items={[
          { title: "输入模块", description: "把小说故事概括、大纲、简介想法或任何原始创作需求粘进来即可。" },
          { title: "角色模块", description: "通过新增、删除、上移、下移来决定本次流程要经过哪些角色和顺序。" },
          { title: "提示词模块", description: "针对当前角色调整身份信息，再编写或绑定它的专属提示词。" },
          { title: "输出模块", description: "直接试跑当前流程，下面就会看到多角色协作后的最新生成结果。" },
        ]}
      />

      <div ref={inputSectionRef} className="scroll-mt-24">
        <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl border bg-muted text-sm font-semibold">01</div>
              <div>
                <CardTitle className="text-lg">输入模块</CardTitle>
                <CardDescription>先定义流程名称，再把故事概括、大纲或原始想法输进来。</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
              <div className="space-y-4 rounded-2xl border bg-muted/20 p-4">
                <div className="space-y-2">
                  <div className="text-sm font-medium">流程名称</div>
                  <Input
                    value={draft.name}
                    disabled={isReadOnly}
                    onChange={(event) => setDraft((current) => {
                      const name = event.target.value;
                      const nextDefinition = { ...current.definition, name };
                      return {
                        ...current,
                        name,
                        definition: nextDefinition,
                        definitionText: stringifyPretty(nextDefinition),
                        isDefinitionTextValid: true,
                      };
                    })}
                    placeholder="例如 热血升级流多角色协作"
                  />
                </div>
                <div className="space-y-2">
                  <div className="text-sm font-medium">流程说明</div>
                  <Input
                    value={draft.description}
                    disabled={isReadOnly}
                    onChange={(event) => setDraft((current) => ({
                      ...current,
                      description: event.target.value,
                    }))}
                    placeholder="说明这条流程适合什么创作阶段和目标。"
                  />
                </div>
                <div className="space-y-2">
                  <div className="text-sm font-medium">快速填充</div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => setStoryInput("请根据以下灵感整理一份小说故事概括，并明确主线冲突与角色目标。")}>
                      故事概括
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => setStoryInput("请根据以下设定整理成可直接开写的章节大纲，突出节奏和冲突推进。")}>
                      章节大纲
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => setStoryInput("请根据以下角色设定整理人物关系、核心欲望和后续成长空间。")}>
                      人物关系
                    </Button>
                  </div>
                </div>
                <div className="rounded-xl border border-dashed bg-background/80 p-3 text-sm text-muted-foreground">
                  小建议：输入尽量包含题材、主角处境、冲突方向和你最想保留的风格线索，这样后面的角色协作会更稳定。
                </div>
              </div>

              <div className="space-y-2 rounded-2xl border bg-[linear-gradient(180deg,rgba(255,255,255,0.95),rgba(248,250,252,0.95))] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-sm font-medium">创作输入</div>
                  <div className="text-xs text-muted-foreground">当前长度：{storyInput.trim().length} 字</div>
                </div>
                <textarea
                  value={storyInput}
                  onChange={(event) => setStoryInput(event.target.value)}
                  className="min-h-52 w-full rounded-xl border border-input bg-background px-4 py-3 text-sm shadow-inner"
                  placeholder="输入小说故事概括、大纲、简介想法，或任何想让流程处理的内容。"
                />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div ref={agentsSectionRef} className="scroll-mt-24">
          <Card className="h-fit overflow-hidden">
            <CardHeader>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl border bg-muted text-sm font-semibold">02</div>
                <div>
                  <CardTitle className="text-lg">角色模块</CardTitle>
                  <CardDescription>左侧负责增减角色步骤，并决定调用顺序。</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <WorkflowAgentSequenceEditor
                agents={agents}
                definition={draft.definition}
                disabled={isReadOnly}
                selectedNodeId={selectedNode?.id ?? ""}
                onSelectNode={setSelectedNodeId}
                onChange={setDefinition}
              />
            </CardContent>
          </Card>
        </div>

        <div ref={promptsSectionRef} className="scroll-mt-24 space-y-3">
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-muted/20 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl border bg-background text-sm font-semibold">03</div>
              <div>
                <div className="text-lg font-semibold">提示词模块</div>
                <div className="text-sm text-muted-foreground">针对当前选中的角色步骤，继续修改角色身份和专属提示词。</div>
              </div>
              <div className="ml-auto text-sm text-muted-foreground">
                当前焦点：第 {selectedStepIndex + 1} 步
              </div>
            </div>

            <WorkflowAgentPromptEditor
              selectedNode={selectedNode}
              agents={agents}
              selectedAgentKey={selectedAgentKey}
              onSelectedAgentKeyChange={setSelectedAgentKey}
              agentForm={agentForm}
              isSavingAgent={saveAgentMutation.isPending}
              onAgentFormChange={(updater) => setAgentForm((current) => updater(current))}
              onSaveAgent={() => saveAgentMutation.mutate()}
              prompts={prompts}
              selectedPromptId={selectedPromptId}
              promptDraft={promptDraft}
              isPromptDirty={isPromptDirty}
              isSavingPrompt={savePromptMutation.isPending}
              isBindingPrompt={bindPromptMutation.isPending}
              currentPromptBindings={promptBindingsQuery.data?.data ?? []}
              onSelectPrompt={(promptId) => {
                const prompt = prompts.find((item) => item.id === promptId);
                if (!prompt) {
                  return;
                }
                setSelectedPromptId(promptId);
                const nextDraft = buildPromptDraft(prompt);
                setPromptDraft(nextDraft);
                setSavedPromptSnapshot(serializePromptDraft(nextDraft));
              }}
              onCreatePrompt={() => {
                const nextDraft = buildPromptDraft();
                nextDraft.name = selectedAgent ? `${selectedAgent.name} 专属提示词` : "";
                nextDraft.key = selectedAgent ? `${createPromptKeySeed(selectedAgent.name)}@v1` : "";
                nextDraft.content = selectedAgent
                  ? `你现在扮演“${selectedAgent.name}”。\n职责：${selectedAgent.description || "请根据输入完成当前步骤。"}`
                  : "";
                setSelectedPromptId("");
                setPromptDraft(nextDraft);
                setSavedPromptSnapshot(serializePromptDraft(nextDraft));
              }}
              onPromptDraftChange={(updater) => setPromptDraft((current) => updater(current))}
              onSavePrompt={() => savePromptMutation.mutate()}
              onResetPrompt={() => {
                if (!selectedPromptId) {
                  const nextDraft = buildPromptDraft();
                  setPromptDraft(nextDraft);
                  setSavedPromptSnapshot(serializePromptDraft(nextDraft));
                  return;
                }
                const prompt = prompts.find((item) => item.id === selectedPromptId);
                const nextDraft = buildPromptDraft(prompt ?? null);
                setPromptDraft(nextDraft);
                setSavedPromptSnapshot(serializePromptDraft(nextDraft));
              }}
              onBindPromptToAgent={() => bindPromptMutation.mutate()}
            />
          </div>
      </div>

      <div ref={outputSectionRef} className="scroll-mt-24">
        <Card className="overflow-hidden">
          <CardHeader>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl border bg-muted text-sm font-semibold">04</div>
              <div>
                <CardTitle className="text-lg">输出模块</CardTitle>
                <CardDescription>使用上面的输入和角色顺序试跑流程，并直接查看多角色协作后的生成结果。</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
              <div className="space-y-4 rounded-2xl border bg-[linear-gradient(180deg,rgba(255,250,244,0.95),rgba(245,249,255,0.95))] p-4">
                <div className="space-y-2">
                  <div className="text-sm font-medium">本次补充要求</div>
                  <textarea
                    value={runtimePromptOverride}
                    onChange={(event) => setRuntimePromptOverride(event.target.value)}
                    className="min-h-32 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                    placeholder="例如：突出爽点、加快节奏、增加人物对话张力。"
                  />
                </div>

                <div className="rounded-xl border border-dashed bg-background/80 p-3 text-sm text-muted-foreground">
                  这里适合写这一次运行才需要强调的要求，例如风格、节奏、禁忌、篇幅和重点，不建议把长期规则都堆在这里。
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button type="button" onClick={() => runMutation.mutate()} disabled={runMutation.isPending || !storyInput.trim()}>
                    {runMutation.isPending ? "生成中..." : "开始协作生成"}
                  </Button>
                  {latestRunDetail?.run.id ? (
                    <Button type="button" variant="outline" onClick={() => onOpenRun(latestRunDetail.run.id)}>
                      查看完整运行详情
                    </Button>
                  ) : null}
                </div>
              </div>

              <div className="rounded-2xl border bg-muted/20 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium">最新生成内容</div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {latestRunDetail?.run.id ? `运行编号：${latestRunDetail.run.id}` : "运行后这里会显示最新结果"}
                    </div>
                  </div>
                  <Badge variant="secondary">{outputStatusLabel}</Badge>
                </div>
                <pre className="mt-3 max-h-[480px] overflow-auto whitespace-pre-wrap rounded-xl bg-slate-950 p-4 text-xs text-slate-100 shadow-inner">
                  {latestRunDetail ? readableOutput : "点击“开始协作生成”后，这里会展示多角色按顺序协作后的最新输出。"}
                </pre>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

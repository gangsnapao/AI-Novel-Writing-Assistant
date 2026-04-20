import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AgentProfile } from "@ai-novel/shared/types/agent";
import type { PromptBinding, PromptTemplate } from "@ai-novel/shared/types/Writing-Assistant/prompting";
import type { WorkflowTemplateSummary } from "@ai-novel/shared/types/Writing-Assistant/workflow";
import {
  bindWritingAssistantPrompt,
  createWritingAssistantPrompt,
  getWritingAssistantWorkflow,
  listWritingAssistantPromptBindings,
  previewWritingAssistantPrompt,
  updateWritingAssistantPrompt,
  updateWritingAssistantPromptBinding,
} from "@/api/writingAssistant";
import type { ApiHttpError } from "@/api/client";
import { queryKeys } from "@/api/queryKeys";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { confirmDiscardChanges } from "./confirmDiscardChanges";
import PromptBindingsCard from "./PromptBindingsCard";
import PromptComposePreviewCard from "./PromptComposePreviewCard";
import PromptEditorCard from "./PromptEditorCard";
import {
  buildPromptDraft,
  createBindingDraft,
  createPreviewDraft,
  serializePromptDraft,
  type BindingDraftState,
  type PreviewDraftState,
  type PromptDraftState,
} from "./promptPanelState";
import { createPromptKeySeed, suggestAvailablePromptKey } from "./promptKeyUtils";
import WritingAssistantGuideCard from "./WritingAssistantGuideCard";

interface PromptsPanelProps {
  prompts: PromptTemplate[];
  agents: AgentProfile[];
  workflows: WorkflowTemplateSummary[];
}

export default function PromptsPanel({ prompts, agents, workflows }: PromptsPanelProps) {
  const scopeLabel = (scope: PromptTemplate["scope"]) => (scope === "system" ? "系统内置" : "自定义");
  const statusLabel = (status: PromptTemplate["status"]) => (status === "active" ? "启用" : "停用");
  const queryClient = useQueryClient();
  const [selectedPromptId, setSelectedPromptId] = useState("");
  const [suppressAutoSelect, setSuppressAutoSelect] = useState(false);
  const [promptDraft, setPromptDraft] = useState<PromptDraftState>(() => buildPromptDraft());
  const [savedPromptSnapshot, setSavedPromptSnapshot] = useState(() => serializePromptDraft(buildPromptDraft()));
  const [bindingDraft, setBindingDraft] = useState<BindingDraftState>(() => createBindingDraft());
  const [previewDraft, setPreviewDraft] = useState<PreviewDraftState>(() => createPreviewDraft(workflows));
  const [updatingBindingId, setUpdatingBindingId] = useState<string | null>(null);

  useEffect(() => {
    if (!suppressAutoSelect && !selectedPromptId && prompts[0]) {
      setSelectedPromptId(prompts[0].id);
    }
  }, [prompts, selectedPromptId, suppressAutoSelect]);

  useEffect(() => {
    if (!previewDraft.workflowTemplateId && workflows[0]) {
      setPreviewDraft(createPreviewDraft(workflows));
    }
  }, [previewDraft.workflowTemplateId, workflows]);

  const selectedWorkflowQuery = useQuery({
    queryKey: queryKeys.writingAssistant.workflowDetail(previewDraft.workflowTemplateId || "idle"),
    queryFn: () => getWritingAssistantWorkflow(previewDraft.workflowTemplateId),
    enabled: Boolean(previewDraft.workflowTemplateId),
  });

  const selectedWorkflowDefinition = selectedWorkflowQuery.data?.data?.draftDefinition
    ?? selectedWorkflowQuery.data?.data?.publishedDefinition
    ?? null;
  const workflowNodes = useMemo(() => selectedWorkflowDefinition?.nodes ?? [], [selectedWorkflowDefinition]);

  useEffect(() => {
    if (!workflowNodes.length) {
      return;
    }
    if (!workflowNodes.some((node) => node.id === previewDraft.workflowNodeId)) {
      setPreviewDraft((current) => ({ ...current, workflowNodeId: workflowNodes[0]?.id ?? "" }));
    }
  }, [previewDraft.workflowNodeId, workflowNodes]);

  const activePromptId = promptDraft.id ?? selectedPromptId;
  const bindingsQuery = useQuery({
    queryKey: queryKeys.writingAssistant.promptBindings(activePromptId || "idle"),
    queryFn: () => listWritingAssistantPromptBindings(activePromptId),
    enabled: Boolean(activePromptId),
  });

  const isPromptDirty = useMemo(() => {
    return serializePromptDraft(promptDraft) !== savedPromptSnapshot;
  }, [promptDraft, savedPromptSnapshot]);

  const applyPromptDraft = (nextDraft: PromptDraftState) => {
    setPromptDraft(nextDraft);
    setSavedPromptSnapshot(serializePromptDraft(nextDraft));
  };

  useEffect(() => {
    if (!selectedPromptId || isPromptDirty) {
      return;
    }
    const selected = prompts.find((prompt) => prompt.id === selectedPromptId);
    if (selected && promptDraft.id !== selected.id) {
      const nextDraft = buildPromptDraft(selected);
      setPromptDraft(nextDraft);
      setSavedPromptSnapshot(serializePromptDraft(nextDraft));
    }
  }, [isPromptDirty, promptDraft.id, prompts, selectedPromptId]);

  const handleSelectPrompt = (nextPromptId: string) => {
    if (nextPromptId === selectedPromptId && !promptDraft.isNew) {
      return;
    }
    if (!confirmDiscardChanges(isPromptDirty, "切换提示词")) {
      return;
    }
    const selected = prompts.find((prompt) => prompt.id === nextPromptId);
    if (!selected) {
      return;
    }
    setSuppressAutoSelect(false);
    setSelectedPromptId(nextPromptId);
    applyPromptDraft(buildPromptDraft(selected));
  };

  const handleCreatePrompt = () => {
    if (!confirmDiscardChanges(isPromptDirty, "新建提示词")) {
      return;
    }
    setSuppressAutoSelect(true);
    setSelectedPromptId("");
    applyPromptDraft(buildPromptDraft());
  };

  const handleResetPrompt = () => {
    if (promptDraft.isNew) {
      applyPromptDraft(buildPromptDraft());
      return;
    }
    const selected = prompts.find((prompt) => prompt.id === selectedPromptId);
    applyPromptDraft(buildPromptDraft(selected ?? null));
  };

  const savePromptMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        key: promptDraft.key.trim() || undefined,
        name: promptDraft.name.trim(),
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
      toast.success(promptDraft.isNew ? "提示词已创建。" : "提示词已更新。");
      setSuppressAutoSelect(false);
      setSelectedPromptId(nextPrompt.id);
      const nextDraft = buildPromptDraft(nextPrompt);
      applyPromptDraft(nextDraft);
      await queryClient.invalidateQueries({ queryKey: queryKeys.writingAssistant.prompts });
      await queryClient.invalidateQueries({ queryKey: queryKeys.writingAssistant.promptBindings(nextPrompt.id) });
    },
    onError: (error) => {
      const httpError = error as ApiHttpError;
      if (promptDraft.isNew && httpError.status === 409) {
        const currentKey = promptDraft.key.trim()
          || `${createPromptKeySeed(promptDraft.name || "prompt")}@v1`;
        const suggestedKey = suggestAvailablePromptKey(prompts, currentKey);
        setPromptDraft((current) => ({ ...current, key: suggestedKey }));
        toast.error("Prompt key 已冲突，已为你推荐一个可用新 key。", {
          description: `建议改用 ${suggestedKey}`,
        });
        return;
      }
      toast.error(error instanceof Error ? error.message : "提示词保存失败。");
    },
  });

  const bindMutation = useMutation({
    mutationFn: async () => {
      const promptId = promptDraft.id ?? selectedPromptId;
      if (!promptId) {
        throw new Error("请先保存提示词，再创建绑定。");
      }
      return bindWritingAssistantPrompt(promptId, {
        targetType: bindingDraft.targetType,
        targetId: bindingDraft.targetId.trim(),
        enabled: bindingDraft.enabled,
        priority: Number(bindingDraft.priority || 100),
      });
    },
    onSuccess: async () => {
      toast.success("提示词绑定已创建。");
      setBindingDraft(createBindingDraft());
      if (activePromptId) {
        await queryClient.invalidateQueries({ queryKey: queryKeys.writingAssistant.promptBindings(activePromptId) });
      }
    },
  });

  const updateBindingMutation = useMutation({
    mutationFn: async ({
      bindingId,
      payload,
    }: {
      bindingId: string;
      payload: { enabled?: boolean; priority?: number };
    }) => {
      setUpdatingBindingId(bindingId);
      return updateWritingAssistantPromptBinding(bindingId, payload);
    },
    onSuccess: async () => {
      toast.success("绑定已更新。");
      if (activePromptId) {
        await queryClient.invalidateQueries({ queryKey: queryKeys.writingAssistant.promptBindings(activePromptId) });
      }
    },
    onSettled: () => {
      setUpdatingBindingId(null);
    },
  });

  const composePreviewMutation = useMutation({
    mutationFn: async () => {
      const selectedNode = workflowNodes.find((node) => node.id === previewDraft.workflowNodeId);
      return previewWritingAssistantPrompt({
        workflowName: selectedWorkflowDefinition?.name,
        nodeName: selectedNode?.name,
        executionPromptAssetKey: selectedNode?.promptAssetKey ?? undefined,
        agentId: previewDraft.agentId || selectedNode?.agentId || undefined,
        workflowNodeId: previewDraft.workflowNodeId || undefined,
        projectId: previewDraft.projectId.trim() || undefined,
        runtimeOverride: previewDraft.runtimeOverride.trim() || undefined,
      });
    },
  });

  const handleToggleBinding = (binding: PromptBinding) => {
    updateBindingMutation.mutate({
      bindingId: binding.id,
      payload: { enabled: !binding.enabled },
    });
  };

  const handleBindingPriorityChange = (binding: PromptBinding, priority: number) => {
    updateBindingMutation.mutate({
      bindingId: binding.id,
      payload: { priority },
    });
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg">提示词列表</CardTitle>
              <CardDescription>创建、更新和绑定提示词模板，并检查最终拼装结果。</CardDescription>
            </div>
            <Button type="button" variant="outline" onClick={handleCreatePrompt}>
              新建
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {prompts.length ? prompts.map((prompt) => {
            const isSelected = selectedPromptId === prompt.id && !promptDraft.isNew;
            return (
              <button
                key={prompt.id}
                type="button"
                onClick={() => handleSelectPrompt(prompt.id)}
                className={`w-full rounded-lg border p-4 text-left transition-colors ${
                  isSelected ? "border-primary bg-primary/5" : "hover:bg-muted/40"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <div className="font-medium">{prompt.name}</div>
                  <Badge variant={prompt.scope === "system" ? "secondary" : "outline"}>{scopeLabel(prompt.scope)}</Badge>
                  <Badge variant={prompt.status === "active" ? "outline" : "destructive"}>{statusLabel(prompt.status)}</Badge>
                </div>
                <div className="mt-1 text-xs text-muted-foreground">{prompt.key || prompt.id}</div>
                <div className="mt-2 text-sm text-muted-foreground line-clamp-3">{prompt.description || "暂无描述"}</div>
              </button>
            );
          }) : (
            <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              当前还没有提示词模板，可以先在右侧创建第一条。
            </div>
          )}
        </CardContent>
      </Card>

      <div className="space-y-4">
        <WritingAssistantGuideCard
          title="提示词页怎么用"
          description="这里不是单纯存文本，而是在管理提示词资产、绑定层级和最终拼装结果。"
          items={[
            {
              title: "先创建提示词模板",
              description: "把稳定可复用的业务提示词存成资产，后续节点或角色才能反复引用。",
            },
            {
              title: "再根据场景创建绑定",
              description: "绑定到角色适合长期默认语气，绑定到流程节点适合只改某个节点行为。",
            },
            {
              title: "最后用拼装预览验收",
              description: "看清最终提示词的来源层级，确认系统层、角色层、节点层和临时补充要求是否叠对了。",
            },
          ]}
        />

        <PromptEditorCard
          promptDraft={promptDraft}
          isDirty={isPromptDirty}
          isSaving={savePromptMutation.isPending}
          onChange={(updater) => setPromptDraft((current) => updater(current))}
          onSave={() => savePromptMutation.mutate()}
          onReset={handleResetPrompt}
        />

        <div className="grid gap-4 xl:grid-cols-2">
          <PromptBindingsCard
            promptId={activePromptId}
            bindingDraft={bindingDraft}
            previewDraft={previewDraft}
            agents={agents}
            workflows={workflows}
            workflowNodes={workflowNodes}
            bindings={bindingsQuery.data?.data ?? []}
            isBindingsLoading={bindingsQuery.isLoading || bindingsQuery.isFetching}
            isBindingCreating={bindMutation.isPending}
            updatingBindingId={updatingBindingId}
            onBindingDraftChange={(updater) => setBindingDraft((current) => updater(current))}
            onPreviewDraftChange={(updater) => setPreviewDraft((current) => updater(current))}
            onCreateBinding={() => bindMutation.mutate()}
            onToggleBinding={handleToggleBinding}
            onPriorityChange={handleBindingPriorityChange}
          />

          <PromptComposePreviewCard
            previewDraft={previewDraft}
            workflows={workflows}
            workflowNodes={workflowNodes}
            agents={agents}
            isPreviewing={composePreviewMutation.isPending}
            previewResult={composePreviewMutation.data?.data}
            onChange={(updater) => setPreviewDraft((current) => updater(current))}
            onPreview={() => composePreviewMutation.mutate()}
          />
        </div>
      </div>
    </div>
  );
}

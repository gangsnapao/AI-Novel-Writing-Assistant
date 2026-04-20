import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { queryKeys } from "@/api/queryKeys";
import {
  createWritingAssistantRun,
  createWritingAssistantWorkflow,
  getWritingAssistantWorkflow,
  listWritingAssistantAgents,
  publishWritingAssistantWorkflow,
  updateWritingAssistantWorkflow,
} from "@/api/writingAssistant";
import type { WorkflowTemplateSummary } from "@ai-novel/shared/types/Writing-Assistant/workflow";
import WorkflowNodeListEditor from "./WorkflowNodeListEditor";
import WorkflowEdgeListEditor from "./WorkflowEdgeListEditor";
import { confirmDiscardChanges } from "./confirmDiscardChanges";
import {
  buildDraftState,
  cloneDraftState,
  createWorkflowKeySeed,
  createDefaultWorkflowDefinition,
  parseTags,
  serializeWorkflowDraft,
  stringifyPretty,
  syncDefinitionMeta,
  type WorkflowDraftState,
} from "./workflowEditorState";
import WritingAssistantActionNotes from "./WritingAssistantActionNotes";
import WritingAssistantGuideCard from "./WritingAssistantGuideCard";

interface WorkflowTemplatesPanelProps {
  templates: WorkflowTemplateSummary[];
  onRunCreated: (runId: string) => void;
}

export default function WorkflowTemplatesPanel({ templates, onRunCreated }: WorkflowTemplatesPanelProps) {
  const queryClient = useQueryClient();
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [suppressAutoSelect, setSuppressAutoSelect] = useState(false);
  const [seedIdea, setSeedIdea] = useState("一个现代社畜穿进修仙宗门，发现自己只能靠记账变强。");
  const [runtimePromptOverride, setRuntimePromptOverride] = useState("请优先保留长篇连载感，避免空泛百科说明。");
  const [draft, setDraft] = useState<WorkflowDraftState>(() => buildDraftState());
  const [savedDraftSnapshot, setSavedDraftSnapshot] = useState(() => serializeWorkflowDraft(buildDraftState()));
  const [latestRunId, setLatestRunId] = useState("");

  const agentsQuery = useQuery({
    queryKey: queryKeys.writingAssistant.agents,
    queryFn: () => listWritingAssistantAgents(),
  });

  useEffect(() => {
    if (!suppressAutoSelect && !selectedTemplateId && templates[0]) {
      setSelectedTemplateId(templates[0].id);
    }
  }, [selectedTemplateId, suppressAutoSelect, templates]);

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
    }
  }, [selectedTemplateQuery.data?.data]);

  const isReadOnly = draft.isSystem && !draft.isNew;
  const isDraftDirty = useMemo(() => serializeWorkflowDraft(draft) !== savedDraftSnapshot, [draft, savedDraftSnapshot]);

  const applyDraft = (nextDraft: WorkflowDraftState) => {
    setDraft(nextDraft);
    setSavedDraftSnapshot(serializeWorkflowDraft(nextDraft));
  };

  const setDefinition = (nextDefinition: WorkflowDraftState["definition"]) => {
    const synced = syncDefinitionMeta(nextDefinition, draft);
    setDraft((current) => ({
      ...current,
      definition: synced,
      definitionText: stringifyPretty(synced),
      isDefinitionTextValid: true,
    }));
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!draft.name.trim()) {
        throw new Error("请先填写工作流名称。");
      }

      const definition = syncDefinitionMeta(draft.definition, draft);
      const generatedKey = draft.key.trim() || `${createWorkflowKeySeed(draft.name)}_${Date.now().toString(36).slice(-6)}`;
      const payload = {
        key: generatedKey,
        name: draft.name.trim(),
        description: draft.description.trim() || undefined,
        tags: parseTags(draft.tagsText),
        definition,
      };

      if (!draft.isNew && draft.id) {
        return updateWritingAssistantWorkflow(draft.id, {
          name: payload.name,
          description: payload.description ?? null,
          tags: payload.tags,
          definition: payload.definition,
        });
      }

      return createWritingAssistantWorkflow(payload);
    },
    onSuccess: (response) => {
      const nextTemplate = response.data;
      if (!nextTemplate) {
        return;
      }
      toast.success(draft.isNew ? "工作流草稿已创建。" : "工作流草稿已更新。");
      setSuppressAutoSelect(false);
      setSelectedTemplateId(nextTemplate.id);
      applyDraft(buildDraftState(nextTemplate));
      queryClient.invalidateQueries({ queryKey: queryKeys.writingAssistant.workflows });
      queryClient.invalidateQueries({ queryKey: queryKeys.writingAssistant.workflowDetail(nextTemplate.id) });
    },
  });

  const publishMutation = useMutation({
    mutationFn: async () => {
      if (!draft.id) {
        throw new Error("请先保存草稿，再发布版本。");
      }
      return publishWritingAssistantWorkflow(draft.id, {});
    },
    onSuccess: (response) => {
      const nextTemplate = response.data;
      if (!nextTemplate) {
        return;
      }
      toast.success("工作流已发布新版本。");
      queryClient.invalidateQueries({ queryKey: queryKeys.writingAssistant.workflows });
      queryClient.invalidateQueries({ queryKey: queryKeys.writingAssistant.workflowDetail(nextTemplate.id) });
    },
  });

  const runMutation = useMutation({
    mutationFn: async () => {
      const templateId = draft.id ?? selectedTemplateId;
      if (!templateId) {
        throw new Error("请先选择一个已保存的工作流模板。");
      }
      return createWritingAssistantRun({
        templateId,
        input: {
          idea: seedIdea,
          projectBrief: seedIdea,
        },
        runtimePromptOverride: runtimePromptOverride.trim() || undefined,
      });
    },
    onSuccess: (response) => {
      const runId = response.data?.run.id;
      if (!runId) {
        return;
      }
      setLatestRunId(runId);
      toast.success("工作流运行已发起。");
      onRunCreated(runId);
    },
  });

  return (
    <div className="grid gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg">流程模板</CardTitle>
              <CardDescription>支持查看、复制、编辑和发布草稿。</CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (!confirmDiscardChanges(isDraftDirty, "新建工作流")) {
                  return;
                }
                setSuppressAutoSelect(true);
                setSelectedTemplateId("");
                applyDraft(buildDraftState());
              }}
            >
              新建
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {templates.map((template) => (
            <button
              key={template.id}
              type="button"
              onClick={() => {
                if (!confirmDiscardChanges(isDraftDirty, "切换工作流模板")) {
                  return;
                }
                setSuppressAutoSelect(false);
                setSelectedTemplateId(template.id);
              }}
              className={`w-full rounded-lg border p-4 text-left transition-colors ${
                selectedTemplateId === template.id && !draft.isNew ? "border-primary bg-primary/5" : "hover:bg-muted/40"
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <div className="font-medium">{template.name}</div>
                <Badge variant={template.isSystem ? "secondary" : "outline"}>
                  {template.isSystem ? "系统模板" : "自定义"}
                </Badge>
                <Badge variant="outline">{template.status === "published" ? "已发布" : "草稿"}</Badge>
              </div>
              <div className="mt-2 text-sm text-muted-foreground">{template.description || "暂无描述"}</div>
              {template.latestVersion ? (
                <div className="mt-2 text-xs text-muted-foreground">版本 V{template.latestVersion}</div>
              ) : null}
            </button>
          ))}
        </CardContent>
      </Card>

      <div className="space-y-4">
        <WritingAssistantGuideCard
          title="流程页操作建议"
          description="这页主要完成三件事：整理创作步骤、保存流程草稿、用测试输入快速试跑。"
          items={[
            {
              title: "先选模板再编辑",
              description: "系统模板适合作为起点；如果是只读模板，先点“复制为草稿”再改。",
            },
            {
              title: "直接在表单里改节点和走向",
              description: "当前优先提供稳定的表单式编辑，尽量不让你接触底层 JSON 和内部编号。",
            },
            {
              title: "发布前先在运行页试跑",
              description: "先用测试灵感跑通，确认审核设置和角色绑定正常，再正式发布版本。",
            },
          ]}
        />

        <Card>
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="text-lg">{draft.isNew ? "新工作流草稿" : draft.name || "工作流编辑器"}</CardTitle>
                <CardDescription>
                  {isReadOnly
                    ? "系统模板当前只读；建议先复制为自定义草稿，再继续编辑。"
                    : "当前页面只保留用户可理解的主要配置项，系统内部字段会自动维护。"}
                </CardDescription>
                {!isReadOnly ? (
                  <div className={`mt-2 text-sm ${isDraftDirty ? "text-amber-700" : "text-emerald-700"}`}>
                    {isDraftDirty ? "当前工作流有未保存修改。" : "当前工作流已保存。"}
                  </div>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                {!draft.isNew ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      if (!confirmDiscardChanges(isDraftDirty, "复制为新草稿")) {
                        return;
                      }
                      setSuppressAutoSelect(true);
                      applyDraft(cloneDraftState(draft));
                    }}
                  >
                    复制为草稿
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => applyDraft(selectedTemplateQuery.data?.data ? buildDraftState(selectedTemplateQuery.data.data) : buildDraftState())}
                >
                  重置
                </Button>
                <Button type="button" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending || isReadOnly}>
                  {saveMutation.isPending ? "保存中..." : draft.isNew ? "创建草稿" : "保存草稿"}
                </Button>
                <Button type="button" variant="secondary" onClick={() => publishMutation.mutate()} disabled={publishMutation.isPending || draft.isNew || isReadOnly}>
                  {publishMutation.isPending ? "发布中..." : "发布版本"}
                </Button>
              </div>
            </div>
            <WritingAssistantActionNotes
              notes={[
                { label: "新建", description: "开始一份空白草稿，不影响当前已保存模板。" },
                { label: "复制为草稿", description: "把当前模板复制成可编辑版本，适合基于系统模板继续开发。" },
                { label: "重置", description: "丢弃当前未保存改动，恢复到刚载入的版本。" },
                { label: "创建/保存草稿", description: "把当前编辑内容保存到数据库，但还不会锁定版本。" },
                { label: "发布版本", description: "基于当前草稿生成一个可运行、可追溯的正式版本。" },
              ]}
            />
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <div className="text-sm font-medium">名称</div>
              <Input
                value={draft.name}
                disabled={isReadOnly}
                onChange={(event) => setDraft((current) => {
                  const name = event.target.value;
                  return {
                    ...current,
                    name,
                    definition: { ...current.definition, name },
                    definitionText: current.isDefinitionTextValid ? stringifyPretty({ ...current.definition, name }) : current.definitionText,
                  };
                })}
                placeholder="例如 长篇多轮创作流"
              />
              <div className="text-xs text-muted-foreground">
                系统会自动生成内部编号，无需手动填写。
              </div>
            </div>

            <textarea
              value={draft.description}
              disabled={isReadOnly}
              onChange={(event) => setDraft((current) => {
                const description = event.target.value;
                const nextDefinition = { ...current.definition, description: description || undefined };
                return {
                  ...current,
                  description,
                  definition: nextDefinition,
                  definitionText: current.isDefinitionTextValid ? stringifyPretty(nextDefinition) : current.definitionText,
                };
              })}
              className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              placeholder="描述这条工作流适用的创作阶段、风格或协作方式。"
            />

            <div className="rounded-lg border bg-muted/20 p-3 text-sm text-muted-foreground">
              内部编号预览：{draft.key.trim() || createWorkflowKeySeed(draft.name)}
            </div>

            <Tabs defaultValue="builder" className="space-y-4">
              <TabsList>
                <TabsTrigger value="builder">流程编辑</TabsTrigger>
                <TabsTrigger value="run">试运行</TabsTrigger>
              </TabsList>

              <TabsContent value="builder" className="space-y-4">
                <div className="rounded-lg border bg-muted/30 p-4 text-sm text-muted-foreground">
                  当前共有 {draft.definition.nodes.length} 个节点、{draft.definition.edges.length} 条边。
                  入口节点：{draft.definition.entryNodeId || "未设置"}。
                </div>
                {!isReadOnly ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const defaultDefinition = syncDefinitionMeta(createDefaultWorkflowDefinition(), draft);
                        setDraft((current) => ({
                          ...current,
                          name: current.name || "最小闭环工作流",
                          description: current.description || "用于 idea_refine -> world_build -> review_gate 最小验证的示例流程。",
                          definition: defaultDefinition,
                          definitionText: stringifyPretty(defaultDefinition),
                          isDefinitionTextValid: true,
                        }));
                      }}
                    >
                      载入最小示例流程
                    </Button>
                    <div className="text-sm text-muted-foreground">
                      会直接填入一套可跑通的基础节点结构，适合从零开始验证。
                    </div>
                  </div>
                ) : null}
                <WorkflowNodeListEditor
                  agents={agentsQuery.data?.data ?? []}
                  definition={draft.definition}
                  disabled={isReadOnly}
                  onChange={setDefinition}
                />
                <WorkflowEdgeListEditor
                  definition={draft.definition}
                  disabled={isReadOnly}
                  onChange={setDefinition}
                />
              </TabsContent>

              <TabsContent value="run" className="space-y-4">
                <WritingAssistantActionNotes
                  notes={[
                    { label: "发起运行", description: "用当前模板和测试输入创建一条新的流程运行记录。" },
                    { label: "打开最新运行", description: "跳到最近一次从本页发起的运行详情，继续观察或审核。" },
                    { label: "附加要求", description: "会作为本次试跑的补充说明，适合临时强调风格、禁忌或目标。" },
                  ]}
                />
                <Input value={seedIdea} onChange={(event) => setSeedIdea(event.target.value)} placeholder="例如：一个现代社畜穿进修仙宗门，发现自己只能靠记账变强。" />
                <textarea
                  value={runtimePromptOverride}
                  onChange={(event) => setRuntimePromptOverride(event.target.value)}
                  className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  placeholder="例如：强调长篇连载感，避免百科式说明。"
                />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" onClick={() => runMutation.mutate()} disabled={runMutation.isPending || !seedIdea.trim() || !(draft.id || selectedTemplateId)}>
                    {runMutation.isPending ? "启动中..." : "发起运行"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!latestRunId}
                    onClick={() => latestRunId && onRunCreated(latestRunId)}
                  >
                    打开最新运行
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      const fallbackIdea = `${draft.name || "当前工作流"}：${draft.description || "请先完成 idea refine，再推进 world build 和 review gate。"}`;
                      setSeedIdea(fallbackIdea);
                    }}
                  >
                    用模板描述填充测试输入
                  </Button>
                </div>
                {latestRunId ? (
                  <div className="text-sm text-muted-foreground">最近一次运行编号：{latestRunId}</div>
                ) : null}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

import type { AgentProfile } from "@ai-novel/shared/types/agent";
import type { PromptBinding, PromptTemplate } from "@ai-novel/shared/types/Writing-Assistant/prompting";
import type { WorkflowNodeDefinition } from "@ai-novel/shared/types/Writing-Assistant/workflow";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { PromptDraftState } from "./promptPanelState";
import { PROMPT_STARTERS } from "./promptPanelState";

export interface BuilderAgentFormState {
  name: string;
  role: string;
  description: string;
  defaultModelRoute: string;
  defaultPromptAssetKey: string;
}

interface WorkflowAgentPromptEditorProps {
  selectedNode: WorkflowNodeDefinition | null;
  agents: AgentProfile[];
  selectedAgentKey: string;
  onSelectedAgentKeyChange: (value: string) => void;
  agentForm: BuilderAgentFormState;
  isSavingAgent: boolean;
  onAgentFormChange: (updater: (current: BuilderAgentFormState) => BuilderAgentFormState) => void;
  onSaveAgent: () => void;
  prompts: PromptTemplate[];
  selectedPromptId: string;
  promptDraft: PromptDraftState;
  isPromptDirty: boolean;
  isSavingPrompt: boolean;
  isBindingPrompt: boolean;
  currentPromptBindings: PromptBinding[];
  onSelectPrompt: (promptId: string) => void;
  onCreatePrompt: () => void;
  onPromptDraftChange: (updater: (current: PromptDraftState) => PromptDraftState) => void;
  onSavePrompt: () => void;
  onResetPrompt: () => void;
  onBindPromptToAgent: () => void;
}

export default function WorkflowAgentPromptEditor({
  selectedNode,
  agents,
  selectedAgentKey,
  onSelectedAgentKeyChange,
  agentForm,
  isSavingAgent,
  onAgentFormChange,
  onSaveAgent,
  prompts,
  selectedPromptId,
  promptDraft,
  isPromptDirty,
  isSavingPrompt,
  isBindingPrompt,
  currentPromptBindings,
  onSelectPrompt,
  onCreatePrompt,
  onPromptDraftChange,
  onSavePrompt,
  onResetPrompt,
  onBindPromptToAgent,
}: WorkflowAgentPromptEditorProps) {
  const selectedAgent = agents.find((agent) => agent.key === selectedAgentKey) ?? null;
  const isPromptBoundToAgent = selectedAgent
    ? currentPromptBindings.some((binding) => binding.targetType === "agent" && binding.targetId === selectedAgent.id && binding.enabled)
    : false;

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg">提示词与角色身份</CardTitle>
            <CardDescription>
              这里用于编辑当前角色的人设说明、职责信息，以及它的自定义提示词。
            </CardDescription>
          </div>
          {selectedNode ? (
            <Badge variant="outline">
              当前步骤：{selectedNode.name}
            </Badge>
          ) : null}
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border bg-muted/20 p-3">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">当前步骤</div>
            <div className="mt-2 text-sm font-semibold">{selectedNode?.name || "未选择"}</div>
          </div>
          <div className="rounded-xl border bg-muted/20 p-3">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">当前角色</div>
            <div className="mt-2 text-sm font-semibold">{selectedAgent?.name || "未选择"}</div>
          </div>
          <div className="rounded-xl border bg-muted/20 p-3">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">提示词状态</div>
            <div className="mt-2 text-sm font-semibold">{isPromptBoundToAgent ? "已绑定可直接使用" : "待绑定到角色"}</div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="space-y-2">
          <div className="text-sm font-medium">当前编辑角色</div>
          <Select value={selectedAgentKey || "__none__"} onValueChange={(value) => onSelectedAgentKeyChange(value === "__none__" ? "" : value)}>
            <SelectTrigger>
              <SelectValue placeholder="选择角色" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">请选择一个角色</SelectItem>
              {agents.map((agent) => (
                <SelectItem key={agent.id} value={agent.key}>{agent.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {selectedAgent ? (
          <div className="grid gap-4 xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
            <div className="space-y-4 rounded-2xl border bg-[linear-gradient(180deg,rgba(250,250,249,0.95),rgba(245,247,250,0.95))] p-4">
              <div>
                <div className="text-sm font-semibold">角色身份信息</div>
                <div className="mt-1 text-sm text-muted-foreground">
                  修改后会直接影响当前角色在流程中的定位和默认行为。
                </div>
              </div>

              <div className="rounded-xl border border-dashed bg-background/80 p-3 text-sm text-muted-foreground">
                建议先把“角色说明”写清楚，再调整提示词内容。角色说明负责长期身份，提示词负责这次具体怎么说、怎么做。
              </div>

              <div className="space-y-2">
                <div className="text-sm font-medium">名称</div>
                <Input
                  value={agentForm.name}
                  onChange={(event) => onAgentFormChange((current) => ({ ...current, name: event.target.value }))}
                  placeholder="例如 世界观策划"
                />
              </div>

              <div className="space-y-2">
                <div className="text-sm font-medium">角色代号</div>
                <Input
                  value={agentForm.role}
                  onChange={(event) => onAgentFormChange((current) => ({ ...current, role: event.target.value }))}
                  placeholder="例如 planner"
                />
              </div>

              <div className="space-y-2">
                <div className="text-sm font-medium">默认模型路由</div>
                <Input
                  value={agentForm.defaultModelRoute}
                  onChange={(event) => onAgentFormChange((current) => ({ ...current, defaultModelRoute: event.target.value }))}
                  placeholder="例如 writer"
                />
              </div>

              <div className="space-y-2">
                <div className="text-sm font-medium">默认提示词入口</div>
                <Input
                  value={agentForm.defaultPromptAssetKey}
                  onChange={(event) => onAgentFormChange((current) => ({ ...current, defaultPromptAssetKey: event.target.value }))}
                  placeholder="例如 workflow.agent.writer@v1"
                />
              </div>

              <div className="space-y-2">
                <div className="text-sm font-medium">角色说明</div>
                <textarea
                  value={agentForm.description}
                  onChange={(event) => onAgentFormChange((current) => ({ ...current, description: event.target.value }))}
                  className="min-h-28 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  placeholder="描述这个角色的职责、口吻和工作边界。"
                />
              </div>

              <Button type="button" onClick={onSaveAgent} disabled={isSavingAgent}>
                {isSavingAgent ? "保存中..." : "保存角色信息"}
              </Button>
            </div>

            <div className="space-y-4 rounded-2xl border bg-[linear-gradient(180deg,rgba(255,250,244,0.95),rgba(245,249,255,0.95))] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">角色自定义提示词</div>
                  <div className="mt-1 text-sm text-muted-foreground">
                    先编辑提示词，再把它绑定到当前角色，这样流程运行时就会按你的要求协作。
                  </div>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={onCreatePrompt}>
                  新建提示词
                </Button>
              </div>

              <div className="rounded-xl border border-dashed bg-background/80 p-3 text-sm text-muted-foreground">
                这里更适合写“表达方式、判断标准、输出习惯”。如果只是这一次运行的额外要求，建议放到输出模块的“本次补充要求”里。
              </div>

              <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_140px]">
                <Select value={selectedPromptId || "__new__"} onValueChange={(value) => (value === "__new__" ? onCreatePrompt() : onSelectPrompt(value))}>
                  <SelectTrigger>
                    <SelectValue placeholder="选择已有提示词" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__new__">当前草稿</SelectItem>
                    {prompts.map((prompt) => (
                      <SelectItem key={prompt.id} value={prompt.id}>{prompt.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="flex items-center rounded-lg border px-3 text-sm text-muted-foreground">
                  {isPromptBoundToAgent ? "已绑定到当前角色" : "尚未绑定到当前角色"}
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <div className="text-sm font-medium">提示词名称</div>
                  <Input
                    value={promptDraft.name}
                    onChange={(event) => onPromptDraftChange((current) => ({ ...current, name: event.target.value }))}
                    placeholder={`例如 ${selectedAgent.name} 专属提示词`}
                  />
                </div>
                <div className="space-y-2">
                  <div className="text-sm font-medium">内部标识</div>
                  <Input
                    value={promptDraft.key}
                    disabled={!promptDraft.isNew}
                    onChange={(event) => onPromptDraftChange((current) => ({ ...current, key: event.target.value }))}
                    placeholder="例如 custom.writer.scene@v1"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-sm font-medium">提示词说明</div>
                <Input
                  value={promptDraft.description}
                  onChange={(event) => onPromptDraftChange((current) => ({ ...current, description: event.target.value }))}
                  placeholder="说明它适合哪类节点、风格或任务。"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {PROMPT_STARTERS.map((starter) => (
                  <Button
                    key={starter.label}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onPromptDraftChange((current) => ({
                      ...current,
                      content: current.content.trim()
                        ? `${current.content.trim()}\n\n${starter.content}`
                        : starter.content,
                    }))}
                  >
                    插入{starter.label}
                  </Button>
                ))}
              </div>

              <textarea
                value={promptDraft.content}
                onChange={(event) => onPromptDraftChange((current) => ({ ...current, content: event.target.value }))}
                className="min-h-[300px] w-full rounded-xl border border-input bg-slate-950 px-3 py-3 font-mono text-sm text-slate-100 shadow-inner"
                placeholder="在这里写当前角色的自定义提示词。"
              />

              <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-background/80 p-3">
                <Button type="button" onClick={onSavePrompt} disabled={isSavingPrompt}>
                  {isSavingPrompt ? "保存中..." : promptDraft.isNew ? "创建提示词" : "更新提示词"}
                </Button>
                <Button type="button" variant="outline" onClick={onResetPrompt}>
                  重置内容
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={onBindPromptToAgent}
                  disabled={isBindingPrompt || !selectedPromptId}
                >
                  {isBindingPrompt ? "绑定中..." : "绑定到当前角色"}
                </Button>
                <div className={`text-xs ${isPromptDirty ? "text-amber-700" : "text-emerald-700"}`}>
                  {isPromptDirty ? "提示词草稿有未保存修改" : "提示词草稿已保存"}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
            先在左侧流程里选中一个角色步骤，或在上方手动选择一个角色，然后再编辑它的身份信息和提示词。
          </div>
        )}
      </CardContent>
    </Card>
  );
}

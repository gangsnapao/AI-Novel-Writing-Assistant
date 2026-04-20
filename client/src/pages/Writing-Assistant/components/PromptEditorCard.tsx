import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import WritingAssistantActionNotes from "./WritingAssistantActionNotes";
import type { PromptDraftState } from "./promptPanelState";
import { PROMPT_STARTERS } from "./promptPanelState";

interface PromptEditorCardProps {
  promptDraft: PromptDraftState;
  isDirty: boolean;
  isSaving: boolean;
  onChange: (updater: (current: PromptDraftState) => PromptDraftState) => void;
  onSave: () => void;
  onReset: () => void;
}

export default function PromptEditorCard({
  promptDraft,
  isDirty,
  isSaving,
  onChange,
  onSave,
  onReset,
}: PromptEditorCardProps) {
  const statusLabel = promptDraft.status === "active" ? "启用" : "停用";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{promptDraft.isNew ? "新提示词" : promptDraft.name || "提示词编辑器"}</CardTitle>
        <CardDescription>系统提示词、角色提示词与绑定提示词都从这里管理。</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <WritingAssistantActionNotes
          notes={[
            { label: "新建", description: "开始一条新的提示词资产，不会影响当前已选提示词。" },
            { label: "创建/更新提示词", description: "保存提示词文本和状态，后续才能绑定到角色或节点。" },
            { label: "重置", description: "回到当前选中提示词的最近一次保存内容。" },
            { label: "停用", description: "保留提示词资产但临时停用，拼装最终提示词时不会再注入。" },
          ]}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 p-3">
          <div className="text-sm text-muted-foreground">
            {isDirty ? "当前提示词有未保存修改。" : "当前提示词已与最近一次保存状态同步。"}
          </div>
          <div className={`text-xs font-medium ${isDirty ? "text-amber-700" : "text-emerald-700"}`}>
            {isDirty ? "未保存" : "已保存"}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <div className="text-sm font-medium">内部标识</div>
            <Input
              value={promptDraft.key}
              onChange={(event) => onChange((current) => ({ ...current, key: event.target.value }))}
              placeholder="例如 custom.writer.fix@v1"
              disabled={!promptDraft.isNew}
            />
          </div>
          <div className="space-y-2">
            <div className="text-sm font-medium">状态</div>
            <div className="flex flex-wrap gap-2">
              {(["active", "disabled"] as const).map((status) => (
                <Button
                  key={status}
                  type="button"
                  variant={promptDraft.status === status ? "default" : "outline"}
                  size="sm"
                  onClick={() => onChange((current) => ({ ...current, status }))}
                >
                  {status === "active" ? "启用" : "停用"}
                </Button>
              ))}
            </div>
            <div className="text-xs text-muted-foreground">当前状态：{statusLabel}</div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-sm font-medium">名称</div>
          <Input
            value={promptDraft.name}
            onChange={(event) => onChange((current) => ({ ...current, name: event.target.value }))}
            placeholder="例如 写手修复补丁提示词"
          />
        </div>

        <div className="space-y-2">
          <div className="text-sm font-medium">描述</div>
          <Input
            value={promptDraft.description}
            onChange={(event) => onChange((current) => ({ ...current, description: event.target.value }))}
            placeholder="描述它适用于哪类节点、风格或修复场景。"
          />
        </div>

        <div className="space-y-2">
          <div className="text-sm font-medium">内容</div>
          <div className="flex flex-wrap gap-2">
            {PROMPT_STARTERS.map((starter) => (
              <Button
                key={starter.label}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onChange((current) => ({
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
            onChange={(event) => onChange((current) => ({ ...current, content: event.target.value }))}
            className="min-h-[220px] w-full rounded-md border border-input bg-slate-950 px-3 py-3 font-mono text-sm text-slate-100"
            placeholder="输入提示词内容。"
          />
          <div className="text-sm text-muted-foreground">
            建议把稳定规则写在提示词模板里，把本次实验性的要求放进“临时补充要求”，便于后续比较效果。
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={onSave} disabled={isSaving}>
            {isSaving ? "保存中..." : promptDraft.isNew ? "创建提示词" : "更新提示词"}
          </Button>
          <Button type="button" variant="outline" onClick={onReset}>
            重置
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

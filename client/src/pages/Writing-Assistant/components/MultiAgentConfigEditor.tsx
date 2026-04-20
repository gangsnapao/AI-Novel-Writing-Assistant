import type { AgentProfile } from "@ai-novel/shared/types/agent";
import type { MultiAgentTaskConfig } from "@ai-novel/shared/types/Writing-Assistant/multiAgent";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface MultiAgentConfigEditorProps {
  agents: AgentProfile[];
  value: Partial<MultiAgentTaskConfig>;
  disabled: boolean;
  onChange: (value: Partial<MultiAgentTaskConfig>) => void;
}

function findAgentName(agents: AgentProfile[], key: string): string {
  return agents.find((agent) => agent.key === key)?.name ?? key;
}

interface OrderedAgentListEditorProps {
  title: string;
  description: string;
  values: string[];
  agents: AgentProfile[];
  disabled: boolean;
  onChange: (values: string[]) => void;
}

function OrderedAgentListEditor({
  title,
  description,
  values,
  agents,
  disabled,
  onChange,
}: OrderedAgentListEditorProps) {
  const fallbackAgentKey = agents[0]?.key ?? "";

  const updateAt = (index: number, nextValue: string) => {
    onChange(values.map((item, itemIndex) => (itemIndex === index ? nextValue : item)));
  };

  const removeAt = (index: number) => {
    onChange(values.filter((_, itemIndex) => itemIndex !== index));
  };

  const moveAt = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= values.length) {
      return;
    }
    const nextValues = [...values];
    const [current] = nextValues.splice(index, 1);
    nextValues.splice(nextIndex, 0, current);
    onChange(nextValues);
  };

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-sm font-medium">{title}</div>
          <div className="text-xs text-muted-foreground">{description}</div>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || !fallbackAgentKey}
          onClick={() => onChange([...values, fallbackAgentKey])}
        >
          新增角色
        </Button>
      </div>

      {values.length ? values.map((agentKey, index) => (
        <div key={`${title}-${index}-${agentKey}`} className="grid gap-2 md:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
          <Select
            value={agentKey}
            onValueChange={(nextValue) => updateAt(index, nextValue)}
            disabled={disabled}
          >
            <SelectTrigger>
              <SelectValue placeholder="选择角色" />
            </SelectTrigger>
            <SelectContent>
              {agents.map((agent) => (
                <SelectItem key={agent.id} value={agent.key}>{agent.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" size="sm" variant="outline" disabled={disabled || index === 0} onClick={() => moveAt(index, -1)}>
            上移
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={disabled || index === values.length - 1} onClick={() => moveAt(index, 1)}>
            下移
          </Button>
          <Button type="button" size="sm" variant="ghost" disabled={disabled} onClick={() => removeAt(index)}>
            删除
          </Button>
        </div>
      )) : (
        <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
          还没有添加角色。点击“新增角色”后即可按顺序配置协作链。
        </div>
      )}

      {values.length ? (
        <div className="text-xs text-muted-foreground">
          当前顺序：{values.map((item) => findAgentName(agents, item)).join(" → ")}
        </div>
      ) : null}
    </div>
  );
}

export default function MultiAgentConfigEditor({
  agents,
  value,
  disabled,
  onChange,
}: MultiAgentConfigEditorProps) {
  const fallbackAgentKey = agents[0]?.key ?? "";
  const sequentialAgentIds = value.sequentialAgentIds ?? [];
  const reviewerAgentIds = value.reviewerAgentIds ?? [];

  return (
    <div className="mt-3 rounded-lg border border-dashed p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-sm font-medium">多角色协作配置</div>
          <div className="text-xs text-muted-foreground">你可以自己决定协作人数，以及先由谁工作、后由谁审核。</div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={value.mode === "sequential" ? "default" : "outline"}
            disabled={disabled}
            onClick={() => onChange({
              ...value,
              mode: "sequential",
              sequentialAgentIds: sequentialAgentIds.length ? sequentialAgentIds : [fallbackAgentKey].filter(Boolean),
            })}
          >
            串行协作
          </Button>
          <Button
            type="button"
            size="sm"
            variant={value.mode === "parallel_review" ? "default" : "outline"}
            disabled={disabled}
            onClick={() => onChange({
              ...value,
              mode: "parallel_review",
              primaryAgentId: (value.primaryAgentId ?? fallbackAgentKey) || null,
              reviewerAgentIds: reviewerAgentIds.length ? reviewerAgentIds : [fallbackAgentKey].filter(Boolean),
              aggregatorAgentId: (value.aggregatorAgentId ?? fallbackAgentKey) || null,
            })}
          >
            并行审阅
          </Button>
        </div>
      </div>

      {value.mode === "sequential" ? (
        <div className="mt-4">
          <OrderedAgentListEditor
            title="串行执行顺序"
            description="从上到下就是执行顺序。你可以自由决定先写作、先审阅，还是先规划再交给写手。"
            values={sequentialAgentIds}
            agents={agents}
            disabled={disabled}
            onChange={(nextValues) => onChange({ ...value, sequentialAgentIds: nextValues })}
          />
        </div>
      ) : null}

      {value.mode === "parallel_review" ? (
        <div className="mt-4 space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-2">
              <div className="text-sm font-medium">主产出 Agent</div>
              <Select
                value={value.primaryAgentId ?? "__none__"}
                onValueChange={(nextValue) => onChange({ ...value, primaryAgentId: nextValue === "__none__" ? null : nextValue })}
                disabled={disabled}
              >
                <SelectTrigger>
                  <SelectValue placeholder="选择主产出角色" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">未设置</SelectItem>
                  {agents.map((agent) => (
                    <SelectItem key={agent.id} value={agent.key}>{agent.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <div className="text-sm font-medium">聚合 Agent</div>
              <Select
                value={value.aggregatorAgentId ?? "__none__"}
                onValueChange={(nextValue) => onChange({ ...value, aggregatorAgentId: nextValue === "__none__" ? null : nextValue })}
                disabled={disabled}
              >
                <SelectTrigger>
                  <SelectValue placeholder="选择汇总角色" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">未设置</SelectItem>
                  {agents.map((agent) => (
                    <SelectItem key={agent.id} value={agent.key}>{agent.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <OrderedAgentListEditor
            title="审阅角色列表"
            description="这些角色会并行给出反馈。你可以自由增减数量，并调整默认展示顺序。"
            values={reviewerAgentIds}
            agents={agents}
            disabled={disabled}
            onChange={(nextValues) => onChange({ ...value, reviewerAgentIds: nextValues })}
          />
        </div>
      ) : null}
    </div>
  );
}

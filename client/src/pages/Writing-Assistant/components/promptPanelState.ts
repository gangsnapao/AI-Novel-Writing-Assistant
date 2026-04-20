import type {
  PromptBindingTargetType,
  PromptTemplate,
} from "@ai-novel/shared/types/Writing-Assistant/prompting";
import type { WorkflowTemplateSummary } from "@ai-novel/shared/types/Writing-Assistant/workflow";

export interface PromptDraftState {
  id?: string;
  key: string;
  name: string;
  description: string;
  status: "active" | "disabled";
  content: string;
  isNew: boolean;
}

export interface BindingDraftState {
  targetType: PromptBindingTargetType;
  targetId: string;
  enabled: boolean;
  priority: string;
}

export interface PreviewDraftState {
  agentId: string;
  workflowTemplateId: string;
  workflowNodeId: string;
  projectId: string;
  runtimeOverride: string;
}

export const PROMPT_STARTERS = [
  {
    label: "写作增强骨架",
    content: [
      "你是本节点的主要写作代理。",
      "目标：在保留已知世界观与角色状态的前提下，产出更有连载感的内容。",
      "要求：",
      "1. 先识别当前节点的写作目标。",
      "2. 明确需要继承的上下文约束。",
      "3. 输出结构化结果，避免空泛总结。",
    ].join("\n"),
  },
  {
    label: "审阅报告骨架",
    content: [
      "你是本节点的审阅代理。",
      "请从剧情逻辑、角色连续性、语言风格三个维度检查输入结果。",
      "输出要求：",
      "1. 给出问题标题。",
      "2. 说明问题细节。",
      "3. 给出可执行的修复建议。",
    ].join("\n"),
  },
] as const;

export function buildPromptDraft(prompt?: PromptTemplate | null): PromptDraftState {
  return {
    id: prompt?.id,
    key: prompt?.key ?? "",
    name: prompt?.name ?? "",
    description: prompt?.description ?? "",
    status: prompt?.status ?? "active",
    content: prompt?.content ?? "",
    isNew: !prompt,
  };
}

export function createBindingDraft(): BindingDraftState {
  return {
    targetType: "agent",
    targetId: "",
    enabled: true,
    priority: "100",
  };
}

export function createPreviewDraft(workflows: WorkflowTemplateSummary[]): PreviewDraftState {
  return {
    agentId: "",
    workflowTemplateId: workflows[0]?.id ?? "",
    workflowNodeId: "",
    projectId: "",
    runtimeOverride: "请优先保留长篇连载感，避免空泛百科说明。",
  };
}

export function serializePromptDraft(draft: PromptDraftState): string {
  return JSON.stringify({
    key: draft.key,
    name: draft.name,
    description: draft.description,
    status: draft.status,
    content: draft.content,
    isNew: draft.isNew,
    id: draft.id ?? null,
  });
}

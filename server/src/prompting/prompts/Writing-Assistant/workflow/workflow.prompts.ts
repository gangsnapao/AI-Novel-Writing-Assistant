import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { z } from "zod";
import type { PromptAsset } from "../../../core/promptTypes";

export const workflowIdeaRefineOutputSchema = z.object({
  refinedIdea: z.string().trim().min(1),
  premise: z.string().trim().min(1),
  goals: z.array(z.string().trim().min(1)).min(2).max(6),
  constraints: z.array(z.string().trim().min(1)).max(6),
  nextFocus: z.string().trim().min(1),
}).strict();

export const workflowWorldBuildOutputSchema = z.object({
  worldSummary: z.string().trim().min(1),
  coreRules: z.array(z.string().trim().min(1)).min(2).max(8),
  factions: z.array(z.string().trim().min(1)).min(1).max(6),
  conflictSources: z.array(z.string().trim().min(1)).min(2).max(8),
  writerWarnings: z.array(z.string().trim().min(1)).max(6),
}).strict();

export const workflowMultiAgentIssueSchema = z.object({
  severity: z.enum(["low", "medium", "high", "critical"]),
  category: z.string().trim().min(1),
  title: z.string().trim().min(1),
  detail: z.string().trim().min(1),
  suggestedAction: z.string().trim().min(1),
  reviewerAgentId: z.string().trim().min(1).optional(),
}).strict();

export const workflowMultiAgentDraftOutputSchema = z.object({
  deliverable: z.string().trim().min(1),
  keyPoints: z.array(z.string().trim().min(1)).min(2).max(8),
  openQuestions: z.array(z.string().trim().min(1)).max(6),
  handoffNote: z.string().trim().min(1),
}).strict();

export const workflowMultiAgentReviewOutputSchema = z.object({
  summary: z.string().trim().min(1),
  verdict: z.enum(["pass", "revise", "block"]),
  issues: z.array(workflowMultiAgentIssueSchema).min(1).max(8),
}).strict();

export const workflowMultiAgentAggregateOutputSchema = z.object({
  summary: z.string().trim().min(1),
  recommendedAction: z.enum(["accept", "revise", "retry"]),
  consolidatedIssues: z.array(workflowMultiAgentIssueSchema).max(12),
  revisionBrief: z.array(z.string().trim().min(1)).max(8),
}).strict();

export interface WorkflowTaskPromptInput {
  workflowName: string;
  nodeName: string;
  context: Record<string, unknown>;
  customInstructions?: string | null;
  agentDirective?: string | null;
}

function buildSharedTaskInput(input: WorkflowTaskPromptInput): string {
  return [
    `流程名称：${input.workflowName}`,
    `节点名称：${input.nodeName}`,
    input.agentDirective?.trim() ? `Agent 角色说明：\n${input.agentDirective.trim()}` : "",
    input.customInstructions?.trim() ? `叠加 Prompt 指令：\n${input.customInstructions.trim()}` : "",
    "结构化上下文：",
    JSON.stringify(input.context, null, 2),
  ].filter(Boolean).join("\n\n");
}

export const workflowIdeaRefinePrompt: PromptAsset<
  WorkflowTaskPromptInput,
  z.infer<typeof workflowIdeaRefineOutputSchema>
> = {
  id: "workflow.idea_refine",
  version: "v1",
  taskType: "planner",
  mode: "structured",
  language: "zh",
  contextPolicy: {
    maxTokensBudget: 0,
  },
  outputSchema: workflowIdeaRefineOutputSchema,
  render: (input: WorkflowTaskPromptInput) => [
    new SystemMessage([
      "你是长篇小说创作流程里的灵感整理节点。",
      "你的任务是把输入里的模糊创作意图整理成后续世界观和剧情规划可消费的稳定结果。",
      "只返回最终 JSON 对象，不要输出 Markdown、解释、注释或额外文本。",
      "结果必须明确：故事前提、当前目标、约束条件、下一步重点。",
    ].join("\n")),
    new HumanMessage(buildSharedTaskInput(input)),
  ],
};

export const workflowWorldBuildPrompt: PromptAsset<
  WorkflowTaskPromptInput,
  z.infer<typeof workflowWorldBuildOutputSchema>
> = {
  id: "workflow.world_build",
  version: "v1",
  taskType: "planner",
  mode: "structured",
  language: "zh",
  contextPolicy: {
    maxTokensBudget: 0,
  },
  outputSchema: workflowWorldBuildOutputSchema,
  render: (input: WorkflowTaskPromptInput) => [
    new SystemMessage([
      "你是长篇小说创作流程里的世界搭建节点。",
      "你的任务是基于现有项目上下文和上游灵感整理结果，生成一个可继续写作规划的世界框架。",
      "只返回最终 JSON 对象，不要输出 Markdown、解释、注释或额外文本。",
      "结果必须清楚说明世界规则、势力格局、冲突来源，以及后续写作要避开的风险。",
    ].join("\n")),
    new HumanMessage(buildSharedTaskInput(input)),
  ],
};

export const workflowMultiAgentDraftPrompt: PromptAsset<
  WorkflowTaskPromptInput,
  z.infer<typeof workflowMultiAgentDraftOutputSchema>
> = {
  id: "workflow.multi_agent.draft",
  version: "v1",
  taskType: "writer",
  mode: "structured",
  language: "zh",
  contextPolicy: {
    maxTokensBudget: 0,
  },
  outputSchema: workflowMultiAgentDraftOutputSchema,
  render: (input: WorkflowTaskPromptInput) => [
    new SystemMessage([
      "你是多 Agent 协作节点里的主产出代理。",
      "你的任务是基于上下文先给出一个可继续被审阅和修订的初稿结果。",
      "只返回最终 JSON 对象，不要输出 Markdown、解释、注释或额外文本。",
      "结果必须包含交付物正文、关键点、待确认问题和交接说明。",
    ].join("\n")),
    new HumanMessage(buildSharedTaskInput(input)),
  ],
};

export const workflowMultiAgentReviewPrompt: PromptAsset<
  WorkflowTaskPromptInput,
  z.infer<typeof workflowMultiAgentReviewOutputSchema>
> = {
  id: "workflow.multi_agent.review",
  version: "v1",
  taskType: "review",
  mode: "structured",
  language: "zh",
  contextPolicy: {
    maxTokensBudget: 0,
  },
  outputSchema: workflowMultiAgentReviewOutputSchema,
  render: (input: WorkflowTaskPromptInput) => [
    new SystemMessage([
      "你是多 Agent 协作节点里的审阅代理。",
      "你的任务是针对当前产出指出问题、风险和修复建议。",
      "只返回最终 JSON 对象，不要输出 Markdown、解释、注释或额外文本。",
      "issues 必须具体、可执行，并标明 severity、category 和 suggestedAction。",
    ].join("\n")),
    new HumanMessage(buildSharedTaskInput(input)),
  ],
};

export const workflowMultiAgentAggregatePrompt: PromptAsset<
  WorkflowTaskPromptInput,
  z.infer<typeof workflowMultiAgentAggregateOutputSchema>
> = {
  id: "workflow.multi_agent.aggregate",
  version: "v1",
  taskType: "review",
  mode: "structured",
  language: "zh",
  contextPolicy: {
    maxTokensBudget: 0,
  },
  outputSchema: workflowMultiAgentAggregateOutputSchema,
  render: (input: WorkflowTaskPromptInput) => [
    new SystemMessage([
      "你是多 Agent 协作节点里的审阅聚合代理。",
      "你的任务是整合多个 reviewer 的结论，形成统一的修订报告。",
      "只返回最终 JSON 对象，不要输出 Markdown、解释、注释或额外文本。",
      "consolidatedIssues 要去重、合并，并尽量形成可直接交给下一轮 writer 的 revision brief。",
    ].join("\n")),
    new HumanMessage(buildSharedTaskInput(input)),
  ],
};

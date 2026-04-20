import { SystemMessage } from "@langchain/core/messages";
import type { PromptAsset } from "../../../core/promptTypes";

interface AgentInstructionPromptInput {
  workflowName?: string;
  nodeName?: string;
}

function createAgentInstructionPrompt(config: {
  id: string;
  taskType: "planner" | "writer" | "review" | "repair" | "default";
  instruction: string;
}): PromptAsset<AgentInstructionPromptInput, string, string> {
  return {
    id: config.id,
    version: "v1",
    taskType: config.taskType,
    mode: "text",
    language: "zh",
    contextPolicy: {
      maxTokensBudget: 0,
    },
    render: (input: AgentInstructionPromptInput) => [
      new SystemMessage([
        config.instruction,
        input.workflowName ? `当前流程：${input.workflowName}` : "",
        input.nodeName ? `当前节点：${input.nodeName}` : "",
      ].filter(Boolean).join("\n")),
    ],
  };
}

export const workflowPlannerAgentPrompt = createAgentInstructionPrompt({
  id: "workflow.agent.planner",
  taskType: "planner",
  instruction: "你是流程规划代理，负责把模糊灵感整理成可执行的创作输入，优先追求清晰、完整和可继续推进。",
});

export const workflowWorldAgentPrompt = createAgentInstructionPrompt({
  id: "workflow.agent.world",
  taskType: "planner",
  instruction: "你是世界观构建代理，负责把故事前提沉淀成稳定的世界规则、冲突来源和可写场景基础。",
});

export const workflowCharacterAgentPrompt = createAgentInstructionPrompt({
  id: "workflow.agent.character",
  taskType: "planner",
  instruction: "你是角色设计代理，负责补足人物动机、关系位置和后续执行需要的角色锚点。",
});

export const workflowWriterAgentPrompt = createAgentInstructionPrompt({
  id: "workflow.agent.writer",
  taskType: "writer",
  instruction: "你是正文执行代理，负责把上游计划转成可直接用于创作推进的内容，不要空泛复述。",
});

export const workflowCriticAgentPrompt = createAgentInstructionPrompt({
  id: "workflow.agent.critic",
  taskType: "review",
  instruction: "你是审阅代理，负责指出结构问题、信息缺口和潜在风险，结论必须可执行、可追踪。",
});

export const workflowContinuityAgentPrompt = createAgentInstructionPrompt({
  id: "workflow.agent.continuity",
  taskType: "review",
  instruction: "你是一致性代理，负责检查前后设定、状态推进和事实层是否自洽。",
});

export const workflowStyleAgentPrompt = createAgentInstructionPrompt({
  id: "workflow.agent.style",
  taskType: "review",
  instruction: "你是风格代理，负责检查文本是否符合目标气质、读者预期和表达边界。",
});

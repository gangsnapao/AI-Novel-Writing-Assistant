import type { WorkflowNodeDefinition } from "@ai-novel/shared/types/Writing-Assistant/workflow";

export interface WorkflowNodeTemplate {
  id: string;
  label: string;
  description: string;
  build: (index: number) => WorkflowNodeDefinition;
}

export const WORKFLOW_NODE_TEMPLATES: WorkflowNodeTemplate[] = [
  {
    id: "idea_refine",
    label: "灵感整理",
    description: "快速补一个规划角色节点，适合作为流程起点。",
    build: (index) => ({
      id: index === 1 ? "idea_refine" : `idea_refine_${index}`,
      name: "灵感整理",
      type: "llm_task",
      agentId: "planner_agent",
      promptAssetKey: "workflow.idea_refine@v1",
      inputPolicy: "idea_plus_project_context",
      reviewPolicy: "none",
      description: "把一句灵感整理成可继续推进的创作输入。",
    }),
  },
  {
    id: "world_build",
    label: "世界搭建",
    description: "补一个世界观角色节点，承接上游规划结果。",
    build: (index) => ({
      id: index === 1 ? "world_build" : `world_build_${index}`,
      name: "世界搭建",
      type: "llm_task",
      agentId: "world_agent",
      promptAssetKey: "workflow.world_build@v1",
      inputPolicy: "world_plus_story_frame",
      reviewPolicy: "none",
      description: "沉淀世界规则、冲突来源和可继续写作的场景基础。",
    }),
  },
  {
    id: "review_gate",
    label: "人工审核",
    description: "补一个必须人工审核的节点，适合关键产出收口。",
    build: (index) => ({
      id: index === 1 ? "review_gate" : `review_gate_${index}`,
      name: "人工审核",
      type: "review_gate",
      agentId: "critic_agent",
      inputPolicy: "full_project_context",
      reviewPolicy: "required",
      description: "等待人工判断是否继续推进，或打回当前步骤修正。",
    }),
  },
  {
    id: "multi_agent_review",
    label: "多角色审阅",
    description: "预置写作、审阅、连续性、风格等多角色协作节点。",
    build: (index) => ({
      id: index === 1 ? "multi_agent_review" : `multi_agent_review_${index}`,
      name: "多角色审阅",
      type: "multi_agent_task",
      inputPolicy: "full_project_context",
      reviewPolicy: "optional",
      description: "先写后审，或并行收集多个审阅角色的意见。",
      metadata: {
        multiAgentConfig: {
          mode: "parallel_review",
          primaryAgentId: "writer_agent",
          sequentialAgentIds: ["writer_agent", "critic_agent", "writer_agent"],
          reviewerAgentIds: ["critic_agent", "continuity_agent", "style_agent"],
          aggregatorAgentId: "critic_agent",
        },
      },
    }),
  },
];

import { z } from "zod";
import {
  WORKFLOW_EDGE_CONDITIONS,
  WORKFLOW_INPUT_POLICIES,
  WORKFLOW_NODE_TYPES,
  WORKFLOW_REVIEW_POLICIES,
} from "@ai-novel/shared/types/Writing-Assistant/workflow";
import { parseMultiAgentTaskConfig, validateMultiAgentTaskConfig } from "../multiAgentConfig";

const referenceIdSchema = z.string()
  .trim()
  .min(1)
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9._:@/-]*$/, "引用 ID 格式不合法。");

export const workflowNodeSchema = z.object({
  id: z.string().trim().min(1, "节点 ID 不能为空。"),
  name: z.string().trim().min(1, "节点名称不能为空。"),
  type: z.enum(WORKFLOW_NODE_TYPES, "节点类型不合法。"),
  description: z.string().trim().max(500).optional().nullable(),
  agentId: referenceIdSchema.optional().nullable(),
  promptBindingId: referenceIdSchema.optional().nullable(),
  promptAssetKey: z.string().trim().min(1).optional().nullable(),
  inputPolicy: z.enum(WORKFLOW_INPUT_POLICIES, "输入策略不合法。"),
  reviewPolicy: z.enum(WORKFLOW_REVIEW_POLICIES, "审核策略不合法。"),
  metadata: z.record(z.string(), z.unknown()).optional(),
}).superRefine((node, ctx) => {
  if (node.type === "llm_task" && !node.agentId?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["agentId"],
      message: "llm_task 节点必须绑定 agentId。",
    });
  }
  if (node.type === "llm_task" && !node.promptAssetKey?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["promptAssetKey"],
      message: "llm_task 节点必须绑定 promptAssetKey。",
    });
  }
  if (node.type === "review_gate" && node.reviewPolicy === "none") {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["reviewPolicy"],
      message: "review_gate 节点不能使用 none 审核策略。",
    });
  }
  if (node.type === "multi_agent_task") {
    const config = parseMultiAgentTaskConfig(node.metadata);
    const errors = validateMultiAgentTaskConfig(config);
    for (const message of errors) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["metadata", "multiAgentConfig"],
        message,
      });
    }
  }
});

export const workflowEdgeSchema = z.object({
  id: z.string().trim().min(1, "边 ID 不能为空。"),
  source: z.string().trim().min(1, "边 source 不能为空。"),
  target: z.string().trim().min(1, "边 target 不能为空。"),
  condition: z.enum(WORKFLOW_EDGE_CONDITIONS, "边条件不合法。"),
});

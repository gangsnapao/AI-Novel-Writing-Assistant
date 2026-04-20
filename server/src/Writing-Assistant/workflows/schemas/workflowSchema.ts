import { z } from "zod";
import type { WorkflowDefinition } from "@ai-novel/shared/types/Writing-Assistant/workflow";
import { workflowEdgeSchema, workflowNodeSchema } from "./nodeSchemas";

export const workflowDefinitionSchema = z.object({
  name: z.string().trim().min(1, "流程名称不能为空。"),
  description: z.string().trim().max(1000).optional().nullable(),
  entryNodeId: z.string().trim().min(1, "entryNodeId 不能为空。"),
  exitNodeIds: z.array(z.string().trim().min(1)).optional(),
  tags: z.array(z.string().trim().min(1)).max(12).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  nodes: z.array(workflowNodeSchema).min(1, "流程至少需要一个节点。"),
  edges: z.array(workflowEdgeSchema),
}).superRefine((definition, ctx) => {
  const nodeIds = new Set<string>();
  const incidentCount = new Map<string, number>();

  for (const [index, node] of definition.nodes.entries()) {
    if (nodeIds.has(node.id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["nodes", index, "id"],
        message: `节点 ID 重复：${node.id}`,
      });
    }
    nodeIds.add(node.id);
    incidentCount.set(node.id, 0);
  }

  if (!nodeIds.has(definition.entryNodeId)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["entryNodeId"],
      message: `起始节点不存在：${definition.entryNodeId}`,
    });
  }

  for (const [index, edge] of definition.edges.entries()) {
    if (!nodeIds.has(edge.source)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["edges", index, "source"],
        message: `边引用了不存在的 source 节点：${edge.source}`,
      });
    }
    if (!nodeIds.has(edge.target)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["edges", index, "target"],
        message: `边引用了不存在的 target 节点：${edge.target}`,
      });
    }
    incidentCount.set(edge.source, (incidentCount.get(edge.source) ?? 0) + 1);
    incidentCount.set(edge.target, (incidentCount.get(edge.target) ?? 0) + 1);
  }

  if (definition.nodes.length > 1) {
    for (const [index, node] of definition.nodes.entries()) {
      if ((incidentCount.get(node.id) ?? 0) === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["nodes", index, "id"],
          message: `节点是孤立的，未连接任何边：${node.id}`,
        });
      }
    }
  }

  if (nodeIds.has(definition.entryNodeId)) {
    const adjacency = new Map<string, string[]>();
    for (const node of definition.nodes) {
      adjacency.set(node.id, []);
    }
    for (const edge of definition.edges) {
      if (nodeIds.has(edge.source) && nodeIds.has(edge.target)) {
        adjacency.get(edge.source)?.push(edge.target);
      }
    }

    const visited = new Set<string>();
    const queue = [definition.entryNodeId];
    while (queue.length > 0) {
      const current = queue.shift();
      if (!current || visited.has(current)) {
        continue;
      }
      visited.add(current);
      for (const next of adjacency.get(current) ?? []) {
        queue.push(next);
      }
    }

    for (const [index, node] of definition.nodes.entries()) {
      if (!visited.has(node.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["nodes", index, "id"],
          message: `节点无法从起始节点到达：${node.id}`,
        });
      }
    }
  }
});

export function validateWorkflowDefinition(input: unknown): WorkflowDefinition {
  return workflowDefinitionSchema.parse(input);
}

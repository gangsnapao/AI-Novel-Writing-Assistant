import type {
  WorkflowDefinition,
  WorkflowEdgeCondition,
  WorkflowNodeDefinition,
  WorkflowRunStatus,
  WorkflowStepStatus,
} from "@ai-novel/shared/types/Writing-Assistant/workflow";

export function findWorkflowNode(definition: WorkflowDefinition, nodeId: string): WorkflowNodeDefinition | null {
  return definition.nodes.find((node) => node.id === nodeId) ?? null;
}

export function resolveNextNodeId(
  definition: WorkflowDefinition,
  currentNodeId: string,
  condition: WorkflowEdgeCondition,
): string | null {
  const edge = definition.edges.find((item) => item.source === currentNodeId && item.condition === condition)
    ?? definition.edges.find((item) => item.source === currentNodeId && item.condition === "always");
  return edge?.target ?? null;
}

export function statusFromStepStatus(stepStatus: WorkflowStepStatus): WorkflowRunStatus {
  switch (stepStatus) {
    case "waiting_review":
      return "waiting_review";
    case "failed":
      return "failed";
    case "cancelled":
      return "cancelled";
    case "completed":
    case "pending":
    case "running":
    case "skipped":
    default:
      return "running";
  }
}

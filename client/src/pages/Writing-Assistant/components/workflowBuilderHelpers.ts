import type { WorkflowDefinition, WorkflowNodeDefinition, WorkflowRunDetail } from "@ai-novel/shared/types/Writing-Assistant/workflow";
export { createPromptKeySeed } from "./promptKeyUtils";

export function syncWorkflowLinearFlow(definition: WorkflowDefinition): WorkflowDefinition {
  const nodes = definition.nodes ?? [];
  return {
    ...definition,
    entryNodeId: nodes[0]?.id ?? "",
    exitNodeIds: nodes.length ? [nodes[nodes.length - 1].id] : [],
    edges: nodes.slice(0, -1).map((node, index) => ({
      id: `edge_${node.id}_to_${nodes[index + 1].id}`,
      source: node.id,
      target: nodes[index + 1].id,
      condition: "success" as const,
    })),
  };
}

export function createAgentStep(index: number, agentKey = "planner_agent"): WorkflowNodeDefinition {
  return {
    id: `step_${index}_${Date.now().toString(36).slice(-4)}`,
    name: `角色步骤 ${index}`,
    type: "llm_task",
    agentId: agentKey,
    promptAssetKey: "",
    inputPolicy: "idea_plus_project_context",
    reviewPolicy: "none",
    description: "",
  };
}

export function createReviewStep(index: number): WorkflowNodeDefinition {
  return {
    id: `review_${index}_${Date.now().toString(36).slice(-4)}`,
    name: `审核步骤 ${index}`,
    type: "review_gate",
    agentId: "critic_agent",
    promptAssetKey: "",
    inputPolicy: "full_project_context",
    reviewPolicy: "required",
    description: "",
  };
}

export function buildWorkflowRunInput(rawInput: string) {
  const value = rawInput.trim();
  return {
    idea: value,
    projectBrief: value,
    rawInput: value,
  };
}

function collectReadableParts(value: unknown, results: string[]) {
  if (!value) {
    return;
  }

  if (typeof value === "string") {
    const nextValue = value.trim();
    if (nextValue) {
      results.push(nextValue);
    }
    return;
  }

  if (Array.isArray(value)) {
    value.forEach((item) => collectReadableParts(item, results));
    return;
  }

  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const priorityKeys = [
      "content",
      "text",
      "chapterText",
      "body",
      "summary",
      "outline",
      "result",
      "rewrite",
      "analysis",
    ];

    priorityKeys.forEach((key) => {
      if (key in record) {
        collectReadableParts(record[key], results);
      }
    });

    Object.entries(record).forEach(([key, item]) => {
      if (priorityKeys.includes(key)) {
        return;
      }
      if (typeof item === "string" || Array.isArray(item) || (item && typeof item === "object")) {
        collectReadableParts(item, results);
      }
    });
  }
}

export function extractReadableWorkflowOutput(runDetail: WorkflowRunDetail | null): string {
  if (!runDetail) {
    return "";
  }

  const finalStepOutput = runDetail.steps.at(-1)?.outputSnapshot;
  const source = finalStepOutput ?? runDetail.run.output ?? null;
  const parts: string[] = [];
  collectReadableParts(source, parts);

  const uniqueParts = Array.from(new Set(parts.map((item) => item.trim()).filter(Boolean)));
  if (uniqueParts.length) {
    return uniqueParts.join("\n\n");
  }

  return source ? JSON.stringify(source, null, 2) : "当前还没有生成结果。";
}

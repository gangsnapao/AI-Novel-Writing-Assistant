import type { WorkflowNodeDefinition } from "@ai-novel/shared/types/Writing-Assistant/workflow";
import { AppError } from "../../../middleware/errorHandler";
import { MultiAgentCoordinator } from "../../agents/runtime/MultiAgentCoordinator";
import { parseMultiAgentTaskConfig, validateMultiAgentTaskConfig } from "../multiAgentConfig";

const multiAgentCoordinator = new MultiAgentCoordinator();

export async function executeMultiAgentStep(input: {
  workflowName: string;
  node: WorkflowNodeDefinition;
  workflowNodeId: string;
  projectId?: string | null;
  context: Record<string, unknown>;
  runtimePromptOverride?: string | null;
}) {
  const config = parseMultiAgentTaskConfig(input.node.metadata);
  const errors = validateMultiAgentTaskConfig(config);
  if (!config || errors.length > 0) {
    throw new AppError(errors[0] ?? "multi_agent_task 配置不完整。", 400);
  }

  return multiAgentCoordinator.execute({
    workflowName: input.workflowName,
    nodeName: input.node.name,
    workflowNodeId: input.workflowNodeId,
    projectId: input.projectId ?? null,
    context: input.context,
    runtimePromptOverride: input.runtimePromptOverride ?? null,
    config,
  });
}

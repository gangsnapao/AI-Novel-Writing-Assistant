import type { WorkflowNodeDefinition } from "@ai-novel/shared/types/Writing-Assistant/workflow";
import { AgentExecutionService } from "../../agents/runtime/AgentExecutionService";

const agentExecutionService = new AgentExecutionService();

export function executeSingleAgentStep(input: {
  workflowName: string;
  node: WorkflowNodeDefinition;
  workflowNodeId: string;
  projectId?: string | null;
  context: Record<string, unknown>;
  runtimePromptOverride?: string | null;
}) {
  return agentExecutionService.execute(input);
}

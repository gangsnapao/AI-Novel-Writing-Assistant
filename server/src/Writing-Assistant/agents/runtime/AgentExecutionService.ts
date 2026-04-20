import type { WorkflowNodeDefinition } from "@ai-novel/shared/types/Writing-Assistant/workflow";
import { getRegisteredPromptAsset } from "../../../prompting/registry";
import { PromptCompositionService } from "../../prompting/services/PromptCompositionService";
import { AgentRegistryService } from "../registry/AgentRegistryService";
import { resolveModel } from "../../../llm/modelRouter";
import { runStructuredPrompt } from "../../../prompting/core/promptRunner";
import { AppError } from "../../../middleware/errorHandler";

function splitPromptAssetKey(assetKey: string): { id: string; version: string } | null {
  const atIndex = assetKey.lastIndexOf("@");
  if (atIndex <= 0 || atIndex >= assetKey.length - 1) {
    return null;
  }
  return {
    id: assetKey.slice(0, atIndex),
    version: assetKey.slice(atIndex + 1),
  };
}

function summarizeOutput(output: Record<string, unknown>): string {
  const values = Object.values(output)
    .flatMap((value) => Array.isArray(value) ? value : [value])
    .filter((value): value is string => typeof value === "string" && value.trim().length > 0);
  return values.slice(0, 2).join(" | ").slice(0, 240) || "步骤执行完成。";
}

export interface AgentExecutionInput {
  workflowName: string;
  node: WorkflowNodeDefinition;
  workflowNodeId: string;
  projectId?: string | null;
  context: Record<string, unknown>;
  runtimePromptOverride?: string | null;
}

export interface AgentExecutionResult {
  output: Record<string, unknown>;
  composedPrompt: string;
  composedPromptMeta: Record<string, unknown>;
  provider?: string | null;
  model?: string | null;
  summary: string;
  issues?: string[];
}

export class AgentExecutionService {
  constructor(
    private readonly compositionService = new PromptCompositionService(),
    private readonly agentRegistryService = new AgentRegistryService(),
  ) {}

  async execute(input: AgentExecutionInput): Promise<AgentExecutionResult> {
    if (!input.node.agentId?.trim()) {
      throw new AppError("当前节点缺少 agentId，无法执行。", 400);
    }
    return this.executeForAgent({
      workflowName: input.workflowName,
      nodeName: input.node.name,
      workflowNodeId: input.workflowNodeId,
      projectId: input.projectId ?? null,
      context: input.context,
      runtimePromptOverride: input.runtimePromptOverride ?? null,
      agentId: input.node.agentId,
      promptAssetKey: input.node.promptAssetKey ?? null,
    });
  }

  async executeForAgent(input: {
    workflowName: string;
    nodeName: string;
    workflowNodeId: string;
    projectId?: string | null;
    context: Record<string, unknown>;
    runtimePromptOverride?: string | null;
    agentId: string;
    promptAssetKey?: string | null;
  }): Promise<AgentExecutionResult> {
    const agent = await this.agentRegistryService.getById(input.agentId);
    const executionPromptAssetKey = input.promptAssetKey?.trim() || agent.defaultPromptAssetKey?.trim();
    if (!executionPromptAssetKey) {
      throw new AppError("当前执行缺少可用的 promptAssetKey。", 400);
    }

    const preview = await this.compositionService.compose({
      workflowName: input.workflowName,
      nodeName: input.nodeName,
      executionPromptAssetKey,
      agentId: agent.id,
      workflowNodeId: input.workflowNodeId,
      projectId: input.projectId ?? null,
      runtimeOverride: input.runtimePromptOverride ?? null,
    });

    const parsedAssetKey = splitPromptAssetKey(executionPromptAssetKey);
    if (!parsedAssetKey) {
      throw new AppError("promptAssetKey 格式不合法。", 400);
    }
    const asset = getRegisteredPromptAsset(parsedAssetKey.id, parsedAssetKey.version);
    if (!asset) {
      throw new AppError(`未注册的 PromptAsset：${executionPromptAssetKey}`, 400);
    }

    const resolvedModel = await resolveModel(agent.defaultModelRoute as never);
    const result = await runStructuredPrompt({
      asset: asset as never,
      promptInput: {
        workflowName: input.workflowName,
        nodeName: input.nodeName,
        context: input.context,
        customInstructions: preview.content || null,
        agentDirective: agent.description,
      },
      options: {
        provider: resolvedModel.provider,
        model: resolvedModel.model,
        temperature: resolvedModel.temperature,
        maxTokens: resolvedModel.maxTokens,
      },
    });

    const output = result.output as Record<string, unknown>;
    return {
      output,
      composedPrompt: preview.content,
      composedPromptMeta: {
        sources: preview.sources,
        executionPromptAssetKey,
        agentId: agent.id,
      },
      provider: result.meta.provider ?? resolvedModel.provider,
      model: result.meta.model ?? resolvedModel.model,
      summary: summarizeOutput(output),
    };
  }
}

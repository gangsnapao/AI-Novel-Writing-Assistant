import type { AgentProfile } from "@ai-novel/shared/types/agent";
import type {
  MultiAgentIssue,
  MultiAgentRunRecord,
  MultiAgentTaskConfig,
} from "@ai-novel/shared/types/Writing-Assistant/multiAgent";
import { AgentExecutionService } from "./AgentExecutionService";
import { AgentRegistryService } from "../registry/AgentRegistryService";

interface MultiAgentCoordinatorInput {
  workflowName: string;
  nodeName: string;
  workflowNodeId: string;
  projectId?: string | null;
  context: Record<string, unknown>;
  runtimePromptOverride?: string | null;
  config: MultiAgentTaskConfig;
}

export interface MultiAgentCoordinatorResult {
  output: Record<string, unknown>;
  composedPrompt: string;
  composedPromptMeta: Record<string, unknown>;
  provider?: string | null;
  model?: string | null;
  summary: string;
  issues: string[];
}

function inferPromptAssetKey(agent: AgentProfile, phase: MultiAgentRunRecord["phase"], config: MultiAgentTaskConfig): string | null {
  if (phase === "aggregate") {
    return config.aggregatePromptAssetKey ?? "workflow.multi_agent.aggregate@v1";
  }
  if (phase === "review") {
    return config.reviewPromptAssetKey ?? "workflow.multi_agent.review@v1";
  }
  if (phase === "primary") {
    return config.draftPromptAssetKey ?? "workflow.multi_agent.draft@v1";
  }
  if (agent.role === "critic" || agent.role === "continuity" || agent.role === "style") {
    return config.reviewPromptAssetKey ?? "workflow.multi_agent.review@v1";
  }
  return config.draftPromptAssetKey ?? "workflow.multi_agent.draft@v1";
}

function issueToLine(issue: MultiAgentIssue): string {
  return `[${issue.severity}] ${issue.category} / ${issue.title}: ${issue.suggestedAction}`;
}

export class MultiAgentCoordinator {
  constructor(
    private readonly agentExecutionService = new AgentExecutionService(),
    private readonly agentRegistryService = new AgentRegistryService(),
  ) {}

  private async executeAgentRun(input: {
    phase: MultiAgentRunRecord["phase"];
    agentId: string;
    workflowName: string;
    nodeName: string;
    workflowNodeId: string;
    projectId?: string | null;
    context: Record<string, unknown>;
    runtimePromptOverride?: string | null;
    config: MultiAgentTaskConfig;
  }): Promise<MultiAgentRunRecord> {
    const agent = await this.agentRegistryService.getById(input.agentId);
    const result = await this.agentExecutionService.executeForAgent({
      workflowName: input.workflowName,
      nodeName: input.nodeName,
      workflowNodeId: input.workflowNodeId,
      projectId: input.projectId ?? null,
      context: input.context,
      runtimePromptOverride: input.runtimePromptOverride ?? null,
      agentId: agent.id,
      promptAssetKey: inferPromptAssetKey(agent, input.phase, input.config),
    });

    return {
      phase: input.phase,
      agentId: agent.key,
      agentName: agent.name,
      summary: result.summary,
      output: result.output,
      composedPrompt: result.composedPrompt,
      composedPromptMeta: result.composedPromptMeta,
      provider: result.provider ?? null,
      model: result.model ?? null,
    };
  }

  async execute(input: MultiAgentCoordinatorInput): Promise<MultiAgentCoordinatorResult> {
    if (input.config.mode === "parallel_review") {
      const primaryAgentId = input.config.primaryAgentId ?? "writer_agent";
      const reviewerAgentIds = input.config.reviewerAgentIds ?? [];
      const aggregateAgentId = input.config.aggregatorAgentId ?? "critic_agent";

      const primary = await this.executeAgentRun({
        phase: "primary",
        agentId: primaryAgentId,
        workflowName: input.workflowName,
        nodeName: `${input.nodeName} · 主产出`,
        workflowNodeId: `${input.workflowNodeId}:primary`,
        projectId: input.projectId,
        context: {
          ...input.context,
          multiAgent: {
            mode: input.config.mode,
            phase: "primary",
            primaryAgentId,
          },
        },
        runtimePromptOverride: input.runtimePromptOverride,
        config: input.config,
      });

      const reviewers = await Promise.all(reviewerAgentIds.map(async (agentId, index) => this.executeAgentRun({
        phase: "review",
        agentId,
        workflowName: input.workflowName,
        nodeName: `${input.nodeName} · 审阅 ${index + 1}`,
        workflowNodeId: `${input.workflowNodeId}:review:${index + 1}`,
        projectId: input.projectId,
        context: {
          ...input.context,
          primaryResult: primary.output,
          primarySummary: primary.summary,
          multiAgent: {
            mode: input.config.mode,
            phase: "review",
            primaryAgentId,
            reviewerAgentId: agentId,
          },
        },
        runtimePromptOverride: input.runtimePromptOverride,
        config: input.config,
      })));

      const aggregate = await this.executeAgentRun({
        phase: "aggregate",
        agentId: aggregateAgentId,
        workflowName: input.workflowName,
        nodeName: `${input.nodeName} · 审阅聚合`,
        workflowNodeId: `${input.workflowNodeId}:aggregate`,
        projectId: input.projectId,
        context: {
          ...input.context,
          primaryResult: primary.output,
          reviewerResults: reviewers.map((reviewer) => ({
            agentId: reviewer.agentId,
            agentName: reviewer.agentName,
            summary: reviewer.summary,
            output: reviewer.output,
          })),
          multiAgent: {
            mode: input.config.mode,
            phase: "aggregate",
            primaryAgentId,
            reviewerAgentIds,
            aggregatorAgentId: aggregateAgentId,
          },
        },
        runtimePromptOverride: input.runtimePromptOverride,
        config: input.config,
      });

      const consolidatedIssues = Array.isArray(aggregate.output.consolidatedIssues)
        ? aggregate.output.consolidatedIssues as MultiAgentIssue[]
        : [];

      return {
        output: {
          mode: "parallel_review",
          primaryResult: primary,
          reviewerResults: reviewers,
          aggregateResult: aggregate,
        },
        composedPrompt: aggregate.composedPrompt,
        composedPromptMeta: {
          mode: input.config.mode,
          agentRuns: [primary, ...reviewers, aggregate].map((item) => ({
            phase: item.phase,
            agentId: item.agentId,
            agentName: item.agentName,
            composedPromptMeta: item.composedPromptMeta,
          })),
        },
        provider: aggregate.provider ?? primary.provider ?? null,
        model: aggregate.model ?? primary.model ?? null,
        summary: typeof aggregate.output.summary === "string" ? aggregate.output.summary : aggregate.summary,
        issues: consolidatedIssues.map(issueToLine),
      };
    }

    const agentIds = input.config.sequentialAgentIds ?? [];
    const runs: MultiAgentRunRecord[] = [];
    let rollingContext: Record<string, unknown> = { ...input.context };

    for (const [index, agentId] of agentIds.entries()) {
      const run = await this.executeAgentRun({
        phase: "sequential",
        agentId,
        workflowName: input.workflowName,
        nodeName: `${input.nodeName} · 串行 ${index + 1}`,
        workflowNodeId: `${input.workflowNodeId}:sequential:${index + 1}`,
        projectId: input.projectId,
        context: {
          ...rollingContext,
          multiAgent: {
            mode: input.config.mode,
            phase: "sequential",
            currentIndex: index + 1,
            totalAgents: agentIds.length,
            previousAgentRuns: runs.map((item) => ({
              agentId: item.agentId,
              agentName: item.agentName,
              summary: item.summary,
              output: item.output,
            })),
          },
        },
        runtimePromptOverride: input.runtimePromptOverride,
        config: input.config,
      });
      runs.push(run);
      rollingContext = {
        ...input.context,
        lastAgentResult: run.output,
        previousAgentRuns: runs.map((item) => ({
          agentId: item.agentId,
          agentName: item.agentName,
          summary: item.summary,
          output: item.output,
        })),
      };
    }

    const finalRun = runs.at(-1);
    return {
      output: {
        mode: "sequential",
        agentRuns: runs,
        finalResult: finalRun?.output ?? {},
      },
      composedPrompt: finalRun?.composedPrompt ?? "",
      composedPromptMeta: {
        mode: input.config.mode,
        agentRuns: runs.map((item) => ({
          phase: item.phase,
          agentId: item.agentId,
          agentName: item.agentName,
          composedPromptMeta: item.composedPromptMeta,
        })),
      },
      provider: finalRun?.provider ?? null,
      model: finalRun?.model ?? null,
      summary: finalRun?.summary ?? "多 Agent 串行执行完成。",
      issues: [],
    };
  }
}

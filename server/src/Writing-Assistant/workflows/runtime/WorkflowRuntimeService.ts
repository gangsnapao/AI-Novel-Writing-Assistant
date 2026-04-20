import type {
  CreateWorkflowRunRequest,
  WorkflowDefinition,
  WorkflowNodeDefinition,
  WorkflowRunDetail,
  SaveWorkflowStepResultRequest,
  WorkflowRunStep,
  WorkflowStepStatus,
} from "@ai-novel/shared/types/Writing-Assistant/workflow";
import type { RejectReviewRequest } from "@ai-novel/shared/types/Writing-Assistant/review";
import { prisma } from "../../../db/prisma";
import { ensureAssetTransferPersistence, isPrismaTableMissingError } from "../../../db/assetTransferPersistenceCompat";
import { AppError } from "../../../middleware/errorHandler";
import { WorkflowRegistryService } from "../registry/WorkflowRegistryService";
import { WorkflowSeedService } from "../services/workflowSeedService";
import {
  parseJson,
  stringifyJson,
  mapWorkflowRunDetail,
  mapWorkflowRunStep,
  mapWorkflowSavedResult,
} from "../workflow.shared";
import { createRun } from "./createRun";
import { findWorkflowNode, resolveNextNodeId, statusFromStepStatus } from "./stepStateMachine";
import { StepContextAssembler } from "./StepContextAssembler";
import { executeSingleAgentStep } from "./executeSingleAgentStep";
import { executeMultiAgentStep } from "./executeMultiAgentStep";
import { ReviewGateService } from "../../reviews/ReviewGateService";
import { AgentRegistryService } from "../../agents/registry/AgentRegistryService";
import { mapWritingAssistantAssetPackageRow } from "../../integration/AssetPackageMapper";

function appendTimeline(
  current: Array<Record<string, unknown>>,
  event: Record<string, unknown>,
): Array<Record<string, unknown>> {
  return [
    ...current,
    {
      at: new Date().toISOString(),
      ...event,
    },
  ];
}

function shouldWaitForReview(node: WorkflowNodeDefinition, stepStatus: WorkflowStepStatus): boolean {
  if (node.type === "review_gate") {
    return true;
  }
  if (stepStatus === "failed") {
    return node.reviewPolicy === "on_fail";
  }
  return node.reviewPolicy === "required";
}

export class WorkflowRuntimeService {
  constructor(
    private readonly registryService = new WorkflowRegistryService(),
    private readonly seedService = new WorkflowSeedService(),
    private readonly contextAssembler = new StepContextAssembler(),
    private readonly reviewGateService = new ReviewGateService(),
    private readonly agentRegistryService = new AgentRegistryService(),
  ) {}

  private async ensureBootstrap(): Promise<void> {
    await this.agentRegistryService.ensureBuiltInProfiles();
    await this.seedService.ensureSystemTemplates();
  }

  private parseDefinition(template: {
    draftDefinitionJson: string;
    publishedDefinitionJson: string | null;
  }, workflowVersion?: { definitionJson: string | null } | null): WorkflowDefinition {
    if (workflowVersion?.definitionJson) {
      return parseJson<WorkflowDefinition>(workflowVersion.definitionJson, {
        name: "",
        nodes: [],
        edges: [],
        entryNodeId: "",
      });
    }
    return parseJson<WorkflowDefinition>(
      template.publishedDefinitionJson ?? template.draftDefinitionJson,
      {
        name: "",
        nodes: [],
        edges: [],
        entryNodeId: "",
      },
    );
  }

  private async loadRunDetailRows(id: string) {
    const run = await prisma.workflowRun.findUnique({
      where: { id },
    });
    if (!run) {
      throw new AppError("WorkflowRun 不存在。", 404);
    }
    const steps = await prisma.workflowRunStep.findMany({
      where: { runId: id },
      orderBy: [
        { seq: "asc" },
        { createdAt: "asc" },
      ],
    });
    const reviews = await prisma.reviewRecord.findMany({
      where: { runId: id },
      orderBy: [
        { createdAt: "desc" },
        { updatedAt: "desc" },
      ],
    });
    const savedResults = await prisma.workflowSavedResult.findMany({
      where: { runId: id },
      orderBy: [
        { createdAt: "desc" },
        { updatedAt: "desc" },
      ],
    });
    let assetPackages: Awaited<ReturnType<typeof prisma.writingAssistantAssetPackage.findMany>> = [];
    try {
      await ensureAssetTransferPersistence();
      assetPackages = await prisma.writingAssistantAssetPackage.findMany({
        where: { workflowRunId: id },
        orderBy: [
          { createdAt: "desc" },
          { updatedAt: "desc" },
        ],
      });
    } catch (error) {
      if (!isPrismaTableMissingError(error)) {
        throw error;
      }
    }
    return {
      run,
      steps,
      reviews: reviews.map((review) => ({
        id: review.id,
        runId: review.runId,
        stepId: review.stepId,
        policy: review.policy,
        status: review.status,
        decisionNote: review.decisionNote,
        retryStrategy: review.retryStrategy as RejectReviewRequest["retryStrategy"] ?? null,
        reviewer: review.reviewer,
        createdAt: review.createdAt.toISOString(),
        updatedAt: review.updatedAt.toISOString(),
      })),
      savedResults: savedResults.map((item) => mapWorkflowSavedResult(item)),
      assetPackages: assetPackages.map((item) => mapWritingAssistantAssetPackageRow(item)),
    };
  }

  async createRunAndStart(input: CreateWorkflowRunRequest): Promise<WorkflowRunDetail> {
    await this.ensureBootstrap();
    const requestedVersion = input.versionId
      ? await prisma.workflowVersion.findFirst({
        where: {
          OR: [
            { id: input.versionId },
          ],
        },
      })
      : null;
    const template = await prisma.workflowTemplate.findFirst({
      where: {
        OR: [
          { id: input.templateId },
          { key: input.templateId },
        ],
      },
      include: {
        publishedVersion: true,
      },
    });
    if (!template) {
      throw new AppError("WorkflowTemplate 不存在。", 404);
    }
    const selectedVersion = requestedVersion && requestedVersion.templateId === template.id
      ? requestedVersion
      : template.publishedVersion;
    const definition = this.parseDefinition(template, selectedVersion);
    const run = await createRun({
      templateId: template.id,
      workflowVersionId: selectedVersion?.id ?? template.publishedVersionId,
      templateName: template.name,
      currentNodeId: definition.entryNodeId,
      projectId: input.projectId ?? null,
      runtimePromptOverride: input.runtimePromptOverride ?? null,
      inputJson: stringifyJson(input.input ?? {}),
      timelineJson: stringifyJson([
        {
          at: new Date().toISOString(),
          event: "run_created",
          templateId: template.id,
          workflowVersionId: selectedVersion?.id ?? template.publishedVersionId ?? null,
          entryNodeId: definition.entryNodeId,
        },
      ]),
    });
    return this.resumeRun(run.id);
  }

  async getRunDetail(id: string): Promise<WorkflowRunDetail> {
    const {
      run,
      steps,
      reviews,
      savedResults,
      assetPackages,
    } = await this.loadRunDetailRows(id);
    return mapWorkflowRunDetail(run, steps, reviews, savedResults, assetPackages);
  }

  async cancelRun(id: string, reason?: string): Promise<WorkflowRunDetail> {
    const { run } = await this.loadRunDetailRows(id);
    const timeline = appendTimeline(parseJson(run.timelineJson, []), {
      event: "run_cancelled",
      reason: reason ?? null,
    });
    await prisma.workflowRun.update({
      where: { id: run.id },
      data: {
        status: "cancelled",
        error: reason ?? run.error,
        finishedAt: new Date(),
        timelineJson: stringifyJson(timeline),
      },
    });
    return this.getRunDetail(id);
  }

  async resumeRun(id: string): Promise<WorkflowRunDetail> {
    await this.ensureBootstrap();
    const {
      run,
      steps,
      reviews,
      savedResults,
      assetPackages,
    } = await this.loadRunDetailRows(id);
    if (run.status === "cancelled" || run.status === "completed") {
      return mapWorkflowRunDetail(run, steps, reviews, savedResults, assetPackages);
    }

    const template = await prisma.workflowTemplate.findUnique({
      where: { id: run.templateId },
      include: {
        publishedVersion: true,
      },
    });
    if (!template) {
      throw new AppError("WorkflowTemplate 不存在。", 404);
    }
    const definition = this.parseDefinition(template, template.publishedVersion);

    let currentRun = run;
    let currentSteps = steps;
    while (currentRun.currentNodeId) {
      const node = findWorkflowNode(definition, currentRun.currentNodeId);
      if (!node) {
        throw new AppError(`当前运行引用了不存在的节点：${currentRun.currentNodeId}`, 500);
      }

      const nextSeq = currentSteps.length + 1;
      const priorSteps = currentSteps.map((step): WorkflowRunStep => mapWorkflowRunStep(step));
      const inputSnapshot = this.contextAssembler.assemble({
        inputPolicy: node.inputPolicy,
        runInput: parseJson<Record<string, unknown> | null>(currentRun.inputJson, null),
        priorSteps,
      });
      const agentProfile = node.agentId
        ? await this.agentRegistryService.getById(node.agentId)
        : null;

      const stepRow = await prisma.workflowRunStep.create({
        data: {
          runId: currentRun.id,
          seq: nextSeq,
          nodeId: node.id,
          nodeName: node.name,
          nodeType: node.type,
          status: "running",
          agentProfileId: agentProfile?.id ?? null,
          inputPolicy: node.inputPolicy,
          reviewPolicy: node.reviewPolicy,
          inputSnapshotJson: stringifyJson(inputSnapshot),
          retryCount: 0,
          startedAt: new Date(),
        },
      });

      let finalStepStatus: WorkflowStepStatus = "completed";
      let outputSnapshot: Record<string, unknown> | null = null;
      let summary: string | null = null;
      let error: string | null = null;
      let composedPrompt: string | null = null;
      let composedPromptMeta: Record<string, unknown> | null = null;
      let provider: string | null = null;
      let model: string | null = null;
      let issues: string[] = [];

      try {
        if (node.type === "review_gate") {
          summary = "等待人工审核。";
          finalStepStatus = "waiting_review";
        } else if (node.type === "multi_agent_task") {
          const executed = await executeMultiAgentStep({
            workflowName: definition.name,
            node,
            workflowNodeId: node.id,
            projectId: currentRun.projectId,
            context: inputSnapshot,
            runtimePromptOverride: currentRun.runtimePromptOverride,
          });
          outputSnapshot = executed.output;
          summary = executed.summary;
          composedPrompt = executed.composedPrompt;
          composedPromptMeta = executed.composedPromptMeta;
          provider = executed.provider ?? null;
          model = executed.model ?? null;
          issues = executed.issues ?? [];
          finalStepStatus = shouldWaitForReview(node, "completed") ? "waiting_review" : "completed";
        } else {
          const executed = await executeSingleAgentStep({
            workflowName: definition.name,
            node,
            workflowNodeId: node.id,
            projectId: currentRun.projectId,
            context: inputSnapshot,
            runtimePromptOverride: currentRun.runtimePromptOverride,
          });
          outputSnapshot = executed.output;
          summary = executed.summary;
          composedPrompt = executed.composedPrompt;
          composedPromptMeta = executed.composedPromptMeta;
          provider = executed.provider ?? null;
          model = executed.model ?? null;
          issues = executed.issues ?? [];
          finalStepStatus = shouldWaitForReview(node, "completed") ? "waiting_review" : "completed";
        }
      } catch (cause) {
        error = cause instanceof Error ? cause.message : "步骤执行失败。";
        summary = error;
        finalStepStatus = shouldWaitForReview(node, "failed") ? "waiting_review" : "failed";
      }

      const timeline = appendTimeline(parseJson(currentRun.timelineJson, []), {
        event: "step_finished",
        nodeId: node.id,
        nodeName: node.name,
        status: finalStepStatus,
        error,
      });

      await prisma.workflowRunStep.update({
        where: { id: stepRow.id },
        data: {
          status: finalStepStatus,
          outputSnapshotJson: outputSnapshot ? stringifyJson(outputSnapshot) : null,
          composedPrompt,
          composedPromptMetaJson: composedPromptMeta ? stringifyJson(composedPromptMeta) : null,
          provider,
          model,
          summary,
          issuesJson: issues.length ? stringifyJson(issues) : null,
          error,
          finishedAt: new Date(),
        },
      });

      if (finalStepStatus === "waiting_review") {
        await this.reviewGateService.createPendingReview(currentRun.id, stepRow.id, node.reviewPolicy);
        await prisma.workflowRun.update({
          where: { id: currentRun.id },
          data: {
            status: statusFromStepStatus(finalStepStatus),
            currentNodeId: node.id,
            error,
            startedAt: currentRun.startedAt ?? new Date(),
            timelineJson: stringifyJson(timeline),
          },
        });
        return this.getRunDetail(currentRun.id);
      }

      if (finalStepStatus === "failed") {
        await prisma.workflowRun.update({
          where: { id: currentRun.id },
          data: {
            status: "failed",
            currentNodeId: node.id,
            error,
            startedAt: currentRun.startedAt ?? new Date(),
            timelineJson: stringifyJson(timeline),
          },
        });
        return this.getRunDetail(currentRun.id);
      }

      const nextNodeId = resolveNextNodeId(definition, node.id, "success");
      const currentOutput = parseJson<Record<string, unknown>>(currentRun.outputJson, {});
      const mergedOutput = outputSnapshot
        ? {
          ...currentOutput,
          [node.id]: outputSnapshot,
        }
        : currentOutput;

      await prisma.workflowRun.update({
        where: { id: currentRun.id },
        data: {
          status: nextNodeId ? "running" : "completed",
          currentNodeId: nextNodeId,
          outputJson: stringifyJson(mergedOutput),
          startedAt: currentRun.startedAt ?? new Date(),
          finishedAt: nextNodeId ? null : new Date(),
          error: null,
          timelineJson: stringifyJson(timeline),
        },
      });

      const latest = await this.loadRunDetailRows(currentRun.id);
      currentRun = latest.run;
      currentSteps = latest.steps;
      if (!nextNodeId) {
        return mapWorkflowRunDetail(
          currentRun,
          currentSteps,
          latest.reviews,
          latest.savedResults,
          latest.assetPackages,
        );
      }
    }

    return this.getRunDetail(currentRun.id);
  }

  async approveStep(runId: string, stepId: string, input: { note?: string; reviewer?: string }): Promise<WorkflowRunDetail> {
    await this.reviewGateService.approve(runId, stepId, input);
    const step = await prisma.workflowRunStep.findFirst({
      where: {
        id: stepId,
        runId,
      },
    });
    if (!step) {
      throw new AppError("WorkflowRunStep 不存在。", 404);
    }
    const run = await prisma.workflowRun.findUnique({
      where: { id: runId },
    });
    if (!run) {
      throw new AppError("WorkflowRun 不存在。", 404);
    }
    const template = await prisma.workflowTemplate.findUnique({
      where: { id: run.templateId },
      include: {
        publishedVersion: true,
      },
    });
    if (!template) {
      throw new AppError("WorkflowTemplate 不存在。", 404);
    }
    const definition = this.parseDefinition(template, template.publishedVersion);
    const nextNodeId = resolveNextNodeId(definition, step.nodeId, "approved")
      ?? resolveNextNodeId(definition, step.nodeId, "success");
    const timeline = appendTimeline(parseJson(run.timelineJson, []), {
      event: "review_approved",
      stepId,
      nodeId: step.nodeId,
    });

    await prisma.workflowRunStep.update({
      where: { id: step.id },
      data: {
        status: "completed",
        finishedAt: step.finishedAt ?? new Date(),
      },
    });
    await prisma.workflowRun.update({
      where: { id: run.id },
      data: {
        status: nextNodeId ? "running" : "completed",
        currentNodeId: nextNodeId,
        error: null,
        finishedAt: nextNodeId ? null : new Date(),
        timelineJson: stringifyJson(timeline),
      },
    });

    return nextNodeId ? this.resumeRun(run.id) : this.getRunDetail(run.id);
  }

  async rejectStep(runId: string, stepId: string, input: RejectReviewRequest): Promise<WorkflowRunDetail> {
    const review = await this.reviewGateService.reject(runId, stepId, input);
    const step = await prisma.workflowRunStep.findFirst({
      where: {
        id: stepId,
        runId,
      },
    });
    if (!step) {
      throw new AppError("WorkflowRunStep 不存在。", 404);
    }
    const run = await prisma.workflowRun.findUnique({
      where: { id: runId },
    });
    if (!run) {
      throw new AppError("WorkflowRun 不存在。", 404);
    }
    const timeline = appendTimeline(parseJson(run.timelineJson, []), {
      event: "review_rejected",
      stepId,
      nodeId: step.nodeId,
      retryStrategy: review.retryStrategy ?? null,
    });

    await prisma.workflowRunStep.update({
      where: { id: step.id },
      data: {
        status: "failed",
        error: input.note ?? "审核驳回。",
        finishedAt: new Date(),
      },
    });

    if (review.retryStrategy === "cancel_run") {
      await prisma.workflowRun.update({
        where: { id: run.id },
        data: {
          status: "cancelled",
          currentNodeId: step.nodeId,
          error: input.note ?? "审核驳回后取消运行。",
          finishedAt: new Date(),
          timelineJson: stringifyJson(timeline),
        },
      });
      return this.getRunDetail(run.id);
    }

    await prisma.workflowRun.update({
      where: { id: run.id },
      data: {
        status: "failed",
        currentNodeId: step.nodeId,
        error: input.note ?? "审核驳回。",
        timelineJson: stringifyJson(timeline),
      },
    });
    return this.retryStep(run.id, step.id);
  }

  async retryStep(runId: string, stepId: string): Promise<WorkflowRunDetail> {
    const run = await prisma.workflowRun.findUnique({
      where: { id: runId },
    });
    if (!run) {
      throw new AppError("WorkflowRun 不存在。", 404);
    }
    const step = await prisma.workflowRunStep.findFirst({
      where: {
        id: stepId,
        runId,
      },
    });
    if (!step) {
      throw new AppError("WorkflowRunStep 不存在。", 404);
    }

    await prisma.workflowRun.update({
      where: { id: run.id },
      data: {
        status: "running",
        currentNodeId: step.nodeId,
        error: null,
        finishedAt: null,
        timelineJson: stringifyJson(appendTimeline(parseJson(run.timelineJson, []), {
          event: "step_retry_requested",
          stepId,
          nodeId: step.nodeId,
        })),
      },
    });
    return this.resumeRun(run.id);
  }

  async saveStepResult(
    runId: string,
    stepId: string,
    input: SaveWorkflowStepResultRequest,
  ): Promise<WorkflowRunDetail> {
    const run = await prisma.workflowRun.findUnique({
      where: { id: runId },
    });
    if (!run) {
      throw new AppError("WorkflowRun 不存在。", 404);
    }
    const step = await prisma.workflowRunStep.findFirst({
      where: {
        id: stepId,
        runId,
      },
    });
    if (!step) {
      throw new AppError("WorkflowRunStep 不存在。", 404);
    }
    if (!step.outputSnapshotJson && !step.summary && !step.composedPrompt) {
      throw new AppError("当前步骤还没有可保存的结果。", 400);
    }

    const fallbackTitle = `${step.nodeName} 备选 ${new Date().toISOString().slice(0, 16).replace("T", " ")}`;
    await prisma.workflowSavedResult.create({
      data: {
        runId,
        stepId,
        stepSeq: step.seq,
        stepNodeId: step.nodeId,
        stepNodeName: step.nodeName,
        agentProfileId: step.agentProfileId,
        title: input.title?.trim() || fallbackTitle,
        note: input.note?.trim() || null,
        summary: step.summary,
        outputSnapshotJson: step.outputSnapshotJson,
        composedPrompt: step.composedPrompt,
      },
    });

    await prisma.workflowRun.update({
      where: { id: runId },
      data: {
        timelineJson: stringifyJson(appendTimeline(parseJson(run.timelineJson, []), {
          event: "saved_result_created",
          stepId,
          nodeId: step.nodeId,
        })),
      },
    });

    return this.getRunDetail(runId);
  }

  async deleteSavedResult(savedResultId: string): Promise<WorkflowRunDetail> {
    const savedResult = await prisma.workflowSavedResult.findUnique({
      where: { id: savedResultId },
    });
    if (!savedResult) {
      throw new AppError("保存结果不存在。", 404);
    }

    const run = await prisma.workflowRun.findUnique({
      where: { id: savedResult.runId },
    });
    if (!run) {
      throw new AppError("WorkflowRun 不存在。", 404);
    }

    await prisma.workflowSavedResult.delete({
      where: { id: savedResultId },
    });

    await prisma.workflowRun.update({
      where: { id: run.id },
      data: {
        timelineJson: stringifyJson(appendTimeline(parseJson(run.timelineJson, []), {
          event: "saved_result_deleted",
          savedResultId,
          stepId: savedResult.stepId,
        })),
      },
    });

    return this.getRunDetail(run.id);
  }
}

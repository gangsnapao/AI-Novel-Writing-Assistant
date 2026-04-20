import type {
  CreateAssetPackageRequest,
  SendAssetPackageToHubRequest,
  WritingAssistantAssetPackage,
} from "@ai-novel/shared/types/Writing-Assistant/assetTransfer";
import type { CreativeHubDraftAsset } from "@ai-novel/shared/types/creativeHubAssets";
import type { CreativeHubThread } from "@ai-novel/shared/types/creativeHub";
import { prisma } from "../../db/prisma";
import { ensureAssetTransferPersistence, isPrismaTableMissingError } from "../../db/assetTransferPersistenceCompat";
import { AppError } from "../../middleware/errorHandler";
import { creativeHubService } from "../../creativeHub/CreativeHubService";
import { CreativeHubDraftAssetService } from "../../creativeHub/assets/CreativeHubDraftAssetService";
import { parseJson } from "../workflows/workflow.shared";
import {
  buildAssetPackagePayload,
  defaultAssetPackageTitle,
  inferRecommendedBindings,
  mapWritingAssistantAssetPackageRow,
} from "./AssetPackageMapper";

interface SendAssetPackageResult {
  package: WritingAssistantAssetPackage;
  thread: CreativeHubThread;
  draftAsset: CreativeHubDraftAsset;
}

function normalizeAssetTransferPersistenceError(error: unknown): never {
  if (isPrismaTableMissingError(error)) {
    throw new AppError("资产集成功能所需的数据表仍未就绪，请检查当前数据库文件是否可写。", 500);
  }
  throw error;
}

export class AssetPackageService {
  constructor(
    private readonly draftAssetService = new CreativeHubDraftAssetService(),
  ) {}

  async getAssetPackage(id: string): Promise<WritingAssistantAssetPackage> {
    await ensureAssetTransferPersistence();
    const row = await prisma.writingAssistantAssetPackage.findUnique({
      where: { id },
    });
    if (!row) {
      throw new AppError("资产包不存在。", 404);
    }
    return mapWritingAssistantAssetPackageRow(row);
  }

  async listRunAssetPackages(workflowRunId: string): Promise<WritingAssistantAssetPackage[]> {
    await ensureAssetTransferPersistence();
    const rows = await prisma.writingAssistantAssetPackage.findMany({
      where: { workflowRunId },
      orderBy: [
        { createdAt: "desc" },
        { updatedAt: "desc" },
      ],
    });
    return rows.map((row) => mapWritingAssistantAssetPackageRow(row));
  }

  async createAssetPackage(
    workflowRunId: string,
    workflowRunStepId: string,
    input: CreateAssetPackageRequest,
  ): Promise<WritingAssistantAssetPackage> {
    await ensureAssetTransferPersistence();
    const [run, step] = await Promise.all([
      prisma.workflowRun.findUnique({
        where: { id: workflowRunId },
      }),
      prisma.workflowRunStep.findFirst({
        where: {
          id: workflowRunStepId,
          runId: workflowRunId,
        },
      }),
    ]);

    if (!run) {
      throw new AppError("WorkflowRun 不存在。", 404);
    }
    if (!step) {
      throw new AppError("WorkflowRunStep 不存在。", 404);
    }
    if (!step.outputSnapshotJson && !step.summary && !step.composedPrompt) {
      throw new AppError("当前步骤还没有可导出的结果。", 400);
    }

    const runInput = parseJson<Record<string, unknown> | null>(run.inputJson, null);
    const stepInputSnapshot = parseJson<Record<string, unknown> | null>(step.inputSnapshotJson, null);
    const stepOutputSnapshot = parseJson<Record<string, unknown> | null>(step.outputSnapshotJson, null);
    const recommendedBindings = inferRecommendedBindings({
      runProjectId: run.projectId,
      runInput,
      stepInputSnapshot,
      stepOutputSnapshot,
    });
    const payload = buildAssetPackagePayload({
      assetType: input.assetType,
      outputSnapshot: stepOutputSnapshot,
      composedPrompt: step.composedPrompt,
      summary: input.summary?.trim() || step.summary,
      metadata: {
        nodeId: step.nodeId,
        nodeName: step.nodeName,
        nodeType: step.nodeType,
        model: step.model,
        provider: step.provider,
      },
    });

    try {
      const row = await prisma.writingAssistantAssetPackage.upsert({
        where: {
          workflowRunStepId_assetType: {
            workflowRunStepId,
            assetType: input.assetType,
          },
        },
        create: {
          workflowRunId,
          workflowRunStepId,
          assetType: input.assetType,
          title: input.title?.trim() || defaultAssetPackageTitle(step.nodeName, input.assetType),
          summary: input.summary?.trim() || step.summary,
          payloadJson: JSON.stringify(payload),
          recommendedBindingsJson: JSON.stringify(recommendedBindings),
          status: "draft",
        },
        update: {
          title: input.title?.trim() || defaultAssetPackageTitle(step.nodeName, input.assetType),
          summary: input.summary?.trim() || step.summary,
          payloadJson: JSON.stringify(payload),
          recommendedBindingsJson: JSON.stringify(recommendedBindings),
        },
      });

      return mapWritingAssistantAssetPackageRow(row);
    } catch (error) {
      normalizeAssetTransferPersistenceError(error);
    }
  }

  async sendAssetPackageToHub(
    packageId: string,
    input: SendAssetPackageToHubRequest,
  ): Promise<SendAssetPackageResult> {
    await ensureAssetTransferPersistence();
    const packageRecord = await prisma.writingAssistantAssetPackage.findUnique({
      where: { id: packageId },
    });
    if (!packageRecord) {
      throw new AppError("资产包不存在。", 404);
    }

    const mappedPackage = mapWritingAssistantAssetPackageRow(packageRecord);
    const nextBindings = {
      ...mappedPackage.recommendedBindings,
      ...(input.resourceBindings ?? {}),
    };
    const thread = input.threadId
      ? await prisma.creativeHubThread.findUnique({
        where: { id: input.threadId },
      }).then(async (existingThread) => {
        if (!existingThread) {
          throw new AppError("Creative Hub 线程不存在。", 404);
        }
        const existingBindings = parseJson<Record<string, unknown> | null>(existingThread.resourceBindingsJson, null);
        return creativeHubService.updateThread(input.threadId!, {
          resourceBindings: {
            ...(existingBindings ?? {}),
            ...nextBindings,
          },
        });
      })
      : await creativeHubService.createThread({
        title: input.createThreadTitle?.trim() || mappedPackage.title,
        resourceBindings: nextBindings,
      });

    const draftAsset = await this.draftAssetService.createFromPackage(thread.id, packageId);
    const updatedPackage = await prisma.writingAssistantAssetPackage.update({
      where: { id: packageId },
      data: {
        status: "sent_to_hub",
        sentThreadId: thread.id,
      },
    });

    return {
      package: mapWritingAssistantAssetPackageRow(updatedPackage),
      thread,
      draftAsset,
    };
  }
}

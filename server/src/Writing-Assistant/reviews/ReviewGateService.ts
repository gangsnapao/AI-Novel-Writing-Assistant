import type {
  ApproveReviewRequest,
  RejectReviewRequest,
  ReviewRecord,
} from "@ai-novel/shared/types/Writing-Assistant/review";
import type { WorkflowReviewPolicy } from "@ai-novel/shared/types/Writing-Assistant/workflow";
import { prisma } from "../../db/prisma";
import { AppError } from "../../middleware/errorHandler";

function mapReviewRecord(row: {
  id: string;
  runId: string;
  stepId: string;
  policy: WorkflowReviewPolicy;
  status: "pending" | "approved" | "rejected";
  decisionNote: string | null;
  retryStrategy: string | null;
  reviewer: string | null;
  createdAt: Date;
  updatedAt: Date;
}): ReviewRecord {
  return {
    id: row.id,
    runId: row.runId,
    stepId: row.stepId,
    policy: row.policy,
    status: row.status,
    decisionNote: row.decisionNote,
    retryStrategy: row.retryStrategy as ReviewRecord["retryStrategy"],
    reviewer: row.reviewer,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class ReviewGateService {
  async createPendingReview(runId: string, stepId: string, policy: WorkflowReviewPolicy): Promise<ReviewRecord> {
    const existing = await prisma.reviewRecord.findFirst({
      where: {
        runId,
        stepId,
        status: "pending",
      },
    });
    if (existing) {
      return mapReviewRecord(existing);
    }
    const row = await prisma.reviewRecord.create({
      data: {
        runId,
        stepId,
        policy,
        status: "pending",
      },
    });
    return mapReviewRecord(row);
  }

  async getPendingReview(runId: string, stepId: string): Promise<ReviewRecord> {
    const row = await prisma.reviewRecord.findFirst({
      where: {
        runId,
        stepId,
        status: "pending",
      },
      orderBy: { createdAt: "desc" },
    });
    if (!row) {
      throw new AppError("当前步骤没有待处理的审核记录。", 404);
    }
    return mapReviewRecord(row);
  }

  async approve(runId: string, stepId: string, input: ApproveReviewRequest): Promise<ReviewRecord> {
    const pending = await this.getPendingReview(runId, stepId);
    const row = await prisma.reviewRecord.update({
      where: { id: pending.id },
      data: {
        status: "approved",
        decisionNote: input.note ?? null,
        reviewer: input.reviewer ?? null,
      },
    });
    return mapReviewRecord(row);
  }

  async reject(runId: string, stepId: string, input: RejectReviewRequest): Promise<ReviewRecord> {
    const pending = await this.getPendingReview(runId, stepId);
    const row = await prisma.reviewRecord.update({
      where: { id: pending.id },
      data: {
        status: "rejected",
        decisionNote: input.note ?? null,
        reviewer: input.reviewer ?? null,
        retryStrategy: input.retryStrategy ?? "retry_current_step",
      },
    });
    return mapReviewRecord(row);
  }
}

import type { WorkflowReviewPolicy } from "./workflow";

export const REVIEW_RECORD_STATUSES = ["pending", "approved", "rejected"] as const;
export type ReviewRecordStatus = typeof REVIEW_RECORD_STATUSES[number];

export const REVIEW_RETRY_STRATEGIES = ["retry_current_step", "cancel_run"] as const;
export type ReviewRetryStrategy = typeof REVIEW_RETRY_STRATEGIES[number];

export interface ReviewRecord {
  id: string;
  runId: string;
  stepId: string;
  policy: WorkflowReviewPolicy;
  status: ReviewRecordStatus;
  decisionNote?: string | null;
  retryStrategy?: ReviewRetryStrategy | null;
  reviewer?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApproveReviewRequest {
  note?: string;
  reviewer?: string;
}

export interface RejectReviewRequest {
  note?: string;
  reviewer?: string;
  retryStrategy?: ReviewRetryStrategy;
}

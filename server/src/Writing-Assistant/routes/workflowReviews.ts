import { Router } from "express";
import { z } from "zod";
import type { ApiResponse } from "@ai-novel/shared/types/api";
import { authMiddleware } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { WorkflowRuntimeService } from "../workflows/runtime/WorkflowRuntimeService";

const router = Router();
const workflowRuntimeService = new WorkflowRuntimeService();

const paramsSchema = z.object({
  id: z.string().trim().min(1),
  stepId: z.string().trim().min(1),
});

const approveSchema = z.object({
  note: z.string().trim().optional(),
  reviewer: z.string().trim().optional(),
});

const rejectSchema = z.object({
  note: z.string().trim().optional(),
  reviewer: z.string().trim().optional(),
  retryStrategy: z.enum(["retry_current_step", "cancel_run"]).optional(),
});

router.use(authMiddleware);

router.post(
  "/runs/:id/steps/:stepId/approve",
  validate({ params: paramsSchema, body: approveSchema }),
  async (req, res, next) => {
    try {
      const { id, stepId } = req.params as z.infer<typeof paramsSchema>;
      const data = await workflowRuntimeService.approveStep(id, stepId, req.body);
      res.status(200).json({
        success: true,
        data,
        message: "审核已通过，流程继续推进。",
      } satisfies ApiResponse<typeof data>);
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  "/runs/:id/steps/:stepId/reject",
  validate({ params: paramsSchema, body: rejectSchema }),
  async (req, res, next) => {
    try {
      const { id, stepId } = req.params as z.infer<typeof paramsSchema>;
      const data = await workflowRuntimeService.rejectStep(id, stepId, req.body);
      res.status(200).json({
        success: true,
        data,
        message: "审核已驳回，流程已按策略处理。",
      } satisfies ApiResponse<typeof data>);
    } catch (error) {
      next(error);
    }
  },
);

export default router;

import { Router } from "express";
import { z } from "zod";
import type { ApiResponse } from "@ai-novel/shared/types/api";
import { authMiddleware } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { PromptTemplateService } from "../prompting/services/PromptTemplateService";
import { PromptBindingService } from "../prompting/services/PromptBindingService";
import { PromptCompositionService } from "../prompting/services/PromptCompositionService";

const router = Router();
const promptTemplateService = new PromptTemplateService();
const promptBindingService = new PromptBindingService();
const promptCompositionService = new PromptCompositionService();

const createPromptSchema = z.object({
  key: z.string().trim().optional(),
  name: z.string().trim().min(1),
  description: z.string().trim().optional(),
  content: z.string().trim().min(1),
  status: z.enum(["active", "disabled"]).optional(),
});

const updatePromptSchema = createPromptSchema.partial().extend({
  description: z.string().trim().nullable().optional(),
});

const bindPromptSchema = z.object({
  targetType: z.enum(["agent", "workflow_node", "project"]),
  targetId: z.string().trim().min(1),
  enabled: z.boolean().optional(),
  priority: z.number().int().min(0).max(10000).optional(),
});

const updateBindingSchema = z.object({
  enabled: z.boolean().optional(),
  priority: z.number().int().min(0).max(10000).optional(),
}).refine((value) => value.enabled !== undefined || value.priority !== undefined, {
  message: "至少提供一个可更新字段。",
});

const previewComposeSchema = z.object({
  workflowName: z.string().trim().optional(),
  nodeName: z.string().trim().optional(),
  executionPromptAssetKey: z.string().trim().optional(),
  agentId: z.string().trim().optional(),
  workflowNodeId: z.string().trim().optional(),
  projectId: z.string().trim().optional(),
  runtimeOverride: z.string().trim().optional(),
});

const idParamsSchema = z.object({
  id: z.string().trim().min(1),
});

router.use(authMiddleware);

router.get("/", async (_req, res, next) => {
  try {
    const data = await promptTemplateService.list();
    res.status(200).json({
      success: true,
      data,
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.post("/", validate({ body: createPromptSchema }), async (req, res, next) => {
  try {
    const data = await promptTemplateService.create(req.body);
    res.status(201).json({
      success: true,
      data,
      message: "PromptTemplate 创建成功。",
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.put("/:id", validate({ params: idParamsSchema, body: updatePromptSchema }), async (req, res, next) => {
  try {
    const { id } = req.params as z.infer<typeof idParamsSchema>;
    const data = await promptTemplateService.update(id, req.body);
    res.status(200).json({
      success: true,
      data,
      message: "PromptTemplate 更新成功。",
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.post("/:id/bind", validate({ params: idParamsSchema, body: bindPromptSchema }), async (req, res, next) => {
  try {
    const { id } = req.params as z.infer<typeof idParamsSchema>;
    const data = await promptBindingService.bind(id, req.body);
    res.status(201).json({
      success: true,
      data,
      message: "PromptBinding 创建成功。",
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.get("/:id/bindings", validate({ params: idParamsSchema }), async (req, res, next) => {
  try {
    const { id } = req.params as z.infer<typeof idParamsSchema>;
    const data = await promptBindingService.listForPromptTemplate(id);
    res.status(200).json({
      success: true,
      data,
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.put("/bindings/:id", validate({ params: idParamsSchema, body: updateBindingSchema }), async (req, res, next) => {
  try {
    const { id } = req.params as z.infer<typeof idParamsSchema>;
    const data = await promptBindingService.updateBinding(id, req.body);
    res.status(200).json({
      success: true,
      data,
      message: "PromptBinding 更新成功。",
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.post("/compose-preview", validate({ body: previewComposeSchema }), async (req, res, next) => {
  try {
    const data = await promptCompositionService.compose(req.body);
    res.status(200).json({
      success: true,
      data,
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

export default router;

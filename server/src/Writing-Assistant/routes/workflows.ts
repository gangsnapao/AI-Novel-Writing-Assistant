import { Router } from "express";
import { z } from "zod";
import type { ApiResponse } from "@ai-novel/shared/types/api";
import {
  WRITING_ASSISTANT_ASSET_TYPES,
} from "@ai-novel/shared/types/Writing-Assistant/assetTransfer";
import { authMiddleware } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { WorkflowRegistryService } from "../workflows/registry/WorkflowRegistryService";
import { WorkflowRuntimeService } from "../workflows/runtime/WorkflowRuntimeService";
import { AssetPackageService } from "../integration/AssetPackageService";

const router = Router();
const workflowRegistryService = new WorkflowRegistryService();
const workflowRuntimeService = new WorkflowRuntimeService();
const assetPackageService = new AssetPackageService();

const createTemplateSchema = z.object({
  key: z.string().trim().min(1),
  name: z.string().trim().min(1),
  description: z.string().trim().optional(),
  tags: z.array(z.string().trim().min(1)).optional(),
  definition: z.record(z.string(), z.unknown()),
});

const updateTemplateSchema = z.object({
  name: z.string().trim().optional(),
  description: z.string().trim().nullable().optional(),
  tags: z.array(z.string().trim().min(1)).optional(),
  definition: z.record(z.string(), z.unknown()),
});

const publishTemplateSchema = z.object({
  note: z.string().trim().optional(),
});

const createRunSchema = z.object({
  templateId: z.string().trim().min(1),
  versionId: z.string().trim().optional(),
  projectId: z.string().trim().optional(),
  input: z.record(z.string(), z.unknown()).optional(),
  runtimePromptOverride: z.string().trim().optional(),
});

const paramsIdSchema = z.object({
  id: z.string().trim().min(1),
});

const retryStepParamsSchema = z.object({
  id: z.string().trim().min(1),
  stepId: z.string().trim().min(1),
});

const savedResultParamsSchema = z.object({
  savedResultId: z.string().trim().min(1),
});

const simpleBodySchema = z.object({
  note: z.string().trim().optional(),
  reason: z.string().trim().optional(),
});

const saveStepResultSchema = z.object({
  title: z.string().trim().optional(),
  note: z.string().trim().optional(),
});

const exportAssetPackageSchema = z.object({
  assetType: z.enum(WRITING_ASSISTANT_ASSET_TYPES),
  title: z.string().trim().optional(),
  summary: z.string().trim().optional(),
});

const sendAssetPackageToHubSchema = z.object({
  threadId: z.string().trim().optional(),
  createThreadTitle: z.string().trim().optional(),
  resourceBindings: z.object({
    novelId: z.string().trim().optional().nullable(),
    chapterId: z.string().trim().optional().nullable(),
    worldId: z.string().trim().optional().nullable(),
    taskId: z.string().trim().optional().nullable(),
    bookAnalysisId: z.string().trim().optional().nullable(),
    formulaId: z.string().trim().optional().nullable(),
    styleProfileId: z.string().trim().optional().nullable(),
    baseCharacterId: z.string().trim().optional().nullable(),
    knowledgeDocumentIds: z.array(z.string().trim().min(1)).optional(),
  }).optional(),
});

router.use(authMiddleware);

router.get("/templates", async (_req, res, next) => {
  try {
    const data = await workflowRegistryService.listTemplates();
    res.status(200).json({
      success: true,
      data,
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.post("/templates", validate({ body: createTemplateSchema }), async (req, res, next) => {
  try {
    const data = await workflowRegistryService.createTemplate(req.body);
    res.status(201).json({
      success: true,
      data,
      message: "WorkflowTemplate 创建成功。",
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.get("/templates/:id", validate({ params: paramsIdSchema }), async (req, res, next) => {
  try {
    const { id } = req.params as z.infer<typeof paramsIdSchema>;
    const data = await workflowRegistryService.getTemplate(id);
    res.status(200).json({
      success: true,
      data,
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.put("/templates/:id", validate({ params: paramsIdSchema, body: updateTemplateSchema }), async (req, res, next) => {
  try {
    const { id } = req.params as z.infer<typeof paramsIdSchema>;
    const data = await workflowRegistryService.updateDraft(id, req.body);
    res.status(200).json({
      success: true,
      data,
      message: "WorkflowTemplate 草稿已更新。",
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.post("/templates/:id/publish", validate({ params: paramsIdSchema, body: publishTemplateSchema }), async (req, res, next) => {
  try {
    const { id } = req.params as z.infer<typeof paramsIdSchema>;
    const data = await workflowRegistryService.publishTemplate(id, req.body);
    res.status(200).json({
      success: true,
      data,
      message: "WorkflowTemplate 已发布。",
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.post("/runs", validate({ body: createRunSchema }), async (req, res, next) => {
  try {
    const data = await workflowRuntimeService.createRunAndStart(req.body);
    res.status(201).json({
      success: true,
      data,
      message: "WorkflowRun 已创建并开始执行。",
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.get("/runs/:id", validate({ params: paramsIdSchema }), async (req, res, next) => {
  try {
    const { id } = req.params as z.infer<typeof paramsIdSchema>;
    const data = await workflowRuntimeService.getRunDetail(id);
    res.status(200).json({
      success: true,
      data,
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.post("/runs/:id/resume", validate({ params: paramsIdSchema, body: simpleBodySchema }), async (req, res, next) => {
  try {
    const { id } = req.params as z.infer<typeof paramsIdSchema>;
    const data = await workflowRuntimeService.resumeRun(id);
    res.status(200).json({
      success: true,
      data,
      message: "WorkflowRun 已继续执行。",
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.post("/runs/:id/cancel", validate({ params: paramsIdSchema, body: simpleBodySchema }), async (req, res, next) => {
  try {
    const { id } = req.params as z.infer<typeof paramsIdSchema>;
    const data = await workflowRuntimeService.cancelRun(id, req.body.reason);
    res.status(200).json({
      success: true,
      data,
      message: "WorkflowRun 已取消。",
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.post("/runs/:id/steps/:stepId/retry", validate({ params: retryStepParamsSchema, body: simpleBodySchema }), async (req, res, next) => {
  try {
    const { id, stepId } = req.params as z.infer<typeof retryStepParamsSchema>;
    const data = await workflowRuntimeService.retryStep(id, stepId);
    res.status(200).json({
      success: true,
      data,
      message: "步骤已发起重跑。",
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.post("/runs/:id/steps/:stepId/saved-results", validate({ params: retryStepParamsSchema, body: saveStepResultSchema }), async (req, res, next) => {
  try {
    const { id, stepId } = req.params as z.infer<typeof retryStepParamsSchema>;
    const data = await workflowRuntimeService.saveStepResult(id, stepId, req.body);
    res.status(201).json({
      success: true,
      data,
      message: "步骤结果已保存为备选。",
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.post("/runs/:id/steps/:stepId/export", validate({
  params: retryStepParamsSchema,
  body: exportAssetPackageSchema,
}), async (req, res, next) => {
  try {
    const { id, stepId } = req.params as z.infer<typeof retryStepParamsSchema>;
    const data = await assetPackageService.createAssetPackage(id, stepId, req.body);
    res.status(201).json({
      success: true,
      data,
      message: "步骤结果已导出为资产包。",
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.get("/asset-packages/:id", validate({ params: paramsIdSchema }), async (req, res, next) => {
  try {
    const { id } = req.params as z.infer<typeof paramsIdSchema>;
    const data = await assetPackageService.getAssetPackage(id);
    res.status(200).json({
      success: true,
      data,
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.post("/asset-packages/:id/send-to-hub", validate({
  params: paramsIdSchema,
  body: sendAssetPackageToHubSchema,
}), async (req, res, next) => {
  try {
    const { id } = req.params as z.infer<typeof paramsIdSchema>;
    const data = await assetPackageService.sendAssetPackageToHub(id, req.body);
    res.status(200).json({
      success: true,
      data,
      message: "资产包已发送到 Creative Hub。",
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.delete("/saved-results/:savedResultId", validate({ params: savedResultParamsSchema }), async (req, res, next) => {
  try {
    const { savedResultId } = req.params as z.infer<typeof savedResultParamsSchema>;
    const data = await workflowRuntimeService.deleteSavedResult(savedResultId);
    res.status(200).json({
      success: true,
      data,
      message: "已删除保存结果。",
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

export default router;

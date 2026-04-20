import { Router } from "express";
import { z } from "zod";
import type { ApiResponse } from "@ai-novel/shared/types/api";
import { authMiddleware } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { AgentRegistryService } from "../agents/registry/AgentRegistryService";

const router = Router();
const agentRegistryService = new AgentRegistryService();

const createAgentSchema = z.object({
  key: z.string().trim().min(1),
  name: z.string().trim().min(1),
  role: z.string().trim().min(1),
  description: z.string().trim().min(1),
  defaultModelRoute: z.string().trim().min(1),
  defaultPromptAssetKey: z.string().trim().optional(),
  allowedNodeTypes: z.array(z.enum(["llm_task", "review_gate", "multi_agent_task"])).min(1),
  toolCapabilities: z.array(z.string().trim().min(1)).optional(),
});

const updateAgentSchema = createAgentSchema.partial().extend({
  defaultPromptAssetKey: z.string().trim().nullable().optional(),
  isActive: z.boolean().optional(),
});

const idParamsSchema = z.object({
  id: z.string().trim().min(1),
});

router.use(authMiddleware);

router.get("/", async (_req, res, next) => {
  try {
    const data = await agentRegistryService.list();
    res.status(200).json({
      success: true,
      data,
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.post("/", validate({ body: createAgentSchema }), async (req, res, next) => {
  try {
    const data = await agentRegistryService.create(req.body);
    res.status(201).json({
      success: true,
      data,
      message: "AgentProfile 创建成功。",
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.get("/:id", validate({ params: idParamsSchema }), async (req, res, next) => {
  try {
    const { id } = req.params as z.infer<typeof idParamsSchema>;
    const data = await agentRegistryService.getById(id);
    res.status(200).json({
      success: true,
      data,
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

router.put("/:id", validate({ params: idParamsSchema, body: updateAgentSchema }), async (req, res, next) => {
  try {
    const { id } = req.params as z.infer<typeof idParamsSchema>;
    const data = await agentRegistryService.update(id, req.body);
    res.status(200).json({
      success: true,
      data,
      message: "AgentProfile 更新成功。",
    } satisfies ApiResponse<typeof data>);
  } catch (error) {
    next(error);
  }
});

export default router;

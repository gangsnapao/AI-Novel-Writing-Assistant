import type {
  BindPromptTemplateRequest,
  PromptBinding,
  PromptBindingTargetType,
  UpdatePromptBindingRequest,
} from "@ai-novel/shared/types/Writing-Assistant/prompting";
import { prisma } from "../../../db/prisma";
import { AppError } from "../../../middleware/errorHandler";

function mapPromptBinding(row: {
  id: string;
  promptTemplateId: string;
  targetType: PromptBindingTargetType;
  targetId: string;
  enabled: boolean;
  priority: number;
  createdAt: Date;
  updatedAt: Date;
}): PromptBinding {
  return {
    id: row.id,
    promptTemplateId: row.promptTemplateId,
    targetType: row.targetType,
    targetId: row.targetId,
    enabled: row.enabled,
    priority: row.priority,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export class PromptBindingService {
  async bind(promptTemplateId: string, input: BindPromptTemplateRequest): Promise<PromptBinding> {
    const template = await prisma.promptTemplate.findUnique({
      where: { id: promptTemplateId },
    });
    if (!template) {
      throw new AppError("PromptTemplate 不存在，无法绑定。", 404);
    }

    const row = await prisma.promptBinding.create({
      data: {
        promptTemplateId,
        targetType: input.targetType,
        targetId: input.targetId,
        enabled: input.enabled ?? true,
        priority: input.priority ?? 100,
      },
    });
    return mapPromptBinding(row);
  }

  async listForPromptTemplate(promptTemplateId: string): Promise<PromptBinding[]> {
    const rows = await prisma.promptBinding.findMany({
      where: {
        promptTemplateId,
      },
      orderBy: [
        { priority: "desc" },
        { createdAt: "asc" },
      ],
    });
    return rows.map((row): PromptBinding => mapPromptBinding(row));
  }

  async listBindings(targetType?: PromptBindingTargetType, targetId?: string): Promise<PromptBinding[]> {
    const rows = await prisma.promptBinding.findMany({
      where: {
        ...(targetType ? { targetType } : {}),
        ...(targetId ? { targetId } : {}),
      },
      orderBy: [
        { priority: "desc" },
        { createdAt: "asc" },
      ],
    });
    return rows.map((row): PromptBinding => mapPromptBinding(row));
  }

  async updateBinding(bindingId: string, input: UpdatePromptBindingRequest): Promise<PromptBinding> {
    const existing = await prisma.promptBinding.findUnique({
      where: { id: bindingId },
    });
    if (!existing) {
      throw new AppError("PromptBinding 不存在。", 404);
    }

    const row = await prisma.promptBinding.update({
      where: { id: bindingId },
      data: {
        ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
      },
    });

    return mapPromptBinding(row);
  }

  async getEnabledBindings(targetType: PromptBindingTargetType, targetId: string): Promise<Array<PromptBinding & {
    templateContent: string;
    templateName: string;
    templateKey?: string | null;
  }>> {
    const rows = await prisma.promptBinding.findMany({
      where: {
        targetType,
        targetId,
        enabled: true,
        promptTemplate: {
          status: "active",
        },
      },
      include: {
        promptTemplate: true,
      },
      orderBy: [
        { priority: "desc" },
        { createdAt: "asc" },
      ],
    });

    return rows.map((row) => ({
      ...mapPromptBinding(row),
      templateContent: row.promptTemplate.content,
      templateName: row.promptTemplate.name,
      templateKey: row.promptTemplate.key,
    }));
  }
}

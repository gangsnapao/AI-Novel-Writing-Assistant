import type {
  CreatePromptTemplateRequest,
  PromptTemplate,
  UpdatePromptTemplateRequest,
} from "@ai-novel/shared/types/Writing-Assistant/prompting";
import { Prisma } from "@prisma/client";
import { prisma } from "../../../db/prisma";
import { AppError } from "../../../middleware/errorHandler";

function mapPromptTemplate(row: {
  id: string;
  key: string | null;
  name: string;
  description: string | null;
  scope: "system" | "user";
  status: "active" | "disabled";
  content: string;
  createdAt: Date;
  updatedAt: Date;
}): PromptTemplate {
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    description: row.description,
    scope: row.scope,
    status: row.status,
    content: row.content,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function normalizePromptKey(key: string | null | undefined): string | null {
  const normalized = key?.trim();
  return normalized ? normalized : null;
}

function isPromptTemplateKeyConflict(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) && typeof error !== "object") {
    return false;
  }

  const candidate = error as {
    code?: unknown;
    meta?: {
      target?: unknown;
    };
    message?: unknown;
  };
  if (candidate.code === "P2002") {
    const target = candidate.meta?.target;
    if (Array.isArray(target) && target.includes("key")) {
      return true;
    }
    if (typeof target === "string" && target.includes("key")) {
      return true;
    }
  }

  return typeof candidate.message === "string"
    && candidate.message.includes("Unique constraint failed")
    && candidate.message.includes("(`key`)");
}

export class PromptTemplateService {
  async list(): Promise<PromptTemplate[]> {
    const rows = await prisma.promptTemplate.findMany({
      orderBy: [
        { scope: "asc" },
        { updatedAt: "desc" },
      ],
    });
    return rows.map((row): PromptTemplate => mapPromptTemplate(row));
  }

  async getById(id: string): Promise<PromptTemplate> {
    const row = await prisma.promptTemplate.findFirst({
      where: {
        OR: [
          { id },
          { key: id },
        ],
      },
    });
    if (!row) {
      throw new AppError("PromptTemplate 不存在。", 404);
    }
    return mapPromptTemplate(row);
  }

  async create(input: CreatePromptTemplateRequest): Promise<PromptTemplate> {
    const normalizedKey = normalizePromptKey(input.key);
    try {
      const row = await prisma.promptTemplate.create({
        data: {
          key: normalizedKey,
          name: input.name,
          description: input.description ?? null,
          content: input.content,
          status: input.status ?? "active",
        },
      });
      return mapPromptTemplate(row);
    } catch (error) {
      if (isPromptTemplateKeyConflict(error)) {
        throw new AppError(
          normalizedKey
            ? `Prompt key "${normalizedKey}" 已存在，请更换一个新的 key。`
            : "Prompt key 已存在，请更换一个新的 key。",
          409,
        );
      }
      throw error;
    }
  }

  async update(id: string, input: UpdatePromptTemplateRequest): Promise<PromptTemplate> {
    const existing = await prisma.promptTemplate.findFirst({
      where: {
        OR: [
          { id },
          { key: id },
        ],
      },
    });
    if (!existing) {
      throw new AppError("PromptTemplate 不存在。", 404);
    }
    const row = await prisma.promptTemplate.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.content !== undefined ? { content: input.content } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
    });
    return mapPromptTemplate(row);
  }
}

import type {
  AgentProfile,
  AgentProfileNodeType,
  CreateAgentProfileRequest,
  UpdateAgentProfileRequest,
} from "@ai-novel/shared/types/agent";
import { prisma } from "../../../db/prisma";
import { AppError } from "../../../middleware/errorHandler";
import { BUILT_IN_AGENT_PROFILES } from "./agentProfiles";

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw?.trim()) {
    return fallback;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function stringifyJson(value: unknown): string {
  return JSON.stringify(value ?? null);
}

function mapAgentProfile(row: {
  id: string;
  key: string;
  name: string;
  role: string;
  description: string;
  defaultModelRoute: string;
  defaultPromptAssetKey: string | null;
  allowedNodeTypesJson: string;
  toolCapabilitiesJson: string | null;
  isSystem: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): AgentProfile {
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    role: row.role,
    description: row.description,
    defaultModelRoute: row.defaultModelRoute,
    defaultPromptAssetKey: row.defaultPromptAssetKey,
    allowedNodeTypes: parseJson<AgentProfileNodeType[]>(row.allowedNodeTypesJson, []),
    toolCapabilities: parseJson<string[]>(row.toolCapabilitiesJson, []),
    isSystem: row.isSystem,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function assertAllowedNodeTypes(value: AgentProfileNodeType[] | undefined): AgentProfileNodeType[] {
  const next = value?.filter(Boolean) ?? [];
  if (next.length === 0) {
    throw new AppError("AgentProfile 至少需要绑定一个 allowedNodeTypes。", 400);
  }
  return next;
}

export class AgentRegistryService {
  async ensureBuiltInProfiles(): Promise<void> {
    for (const profile of BUILT_IN_AGENT_PROFILES) {
      await prisma.agentProfile.upsert({
        where: { key: profile.key },
        create: {
          key: profile.key,
          name: profile.name,
          role: profile.role,
          description: profile.description,
          defaultModelRoute: profile.defaultModelRoute,
          defaultPromptAssetKey: profile.defaultPromptAssetKey ?? null,
          allowedNodeTypesJson: stringifyJson(profile.allowedNodeTypes),
          toolCapabilitiesJson: stringifyJson(profile.toolCapabilities ?? []),
          isSystem: true,
          isActive: true,
        },
        update: {
          name: profile.name,
          role: profile.role,
          description: profile.description,
          defaultModelRoute: profile.defaultModelRoute,
          defaultPromptAssetKey: profile.defaultPromptAssetKey ?? null,
          allowedNodeTypesJson: stringifyJson(profile.allowedNodeTypes),
          toolCapabilitiesJson: stringifyJson(profile.toolCapabilities ?? []),
          isSystem: true,
          isActive: true,
        },
      });
    }
  }

  async list(): Promise<AgentProfile[]> {
    await this.ensureBuiltInProfiles();
    const rows = await prisma.agentProfile.findMany({
      orderBy: [
        { isSystem: "desc" },
        { key: "asc" },
      ],
    });
    return rows.map((row): AgentProfile => mapAgentProfile(row));
  }

  async getById(id: string): Promise<AgentProfile> {
    await this.ensureBuiltInProfiles();
    const row = await prisma.agentProfile.findFirst({
      where: {
        OR: [
          { id },
          { key: id },
        ],
      },
    });
    if (!row) {
      throw new AppError("AgentProfile 不存在。", 404);
    }
    return mapAgentProfile(row);
  }

  async create(input: CreateAgentProfileRequest): Promise<AgentProfile> {
    const allowedNodeTypes = assertAllowedNodeTypes(input.allowedNodeTypes);
    const row = await prisma.agentProfile.create({
      data: {
        key: input.key,
        name: input.name,
        role: input.role,
        description: input.description,
        defaultModelRoute: input.defaultModelRoute,
        defaultPromptAssetKey: input.defaultPromptAssetKey ?? null,
        allowedNodeTypesJson: stringifyJson(allowedNodeTypes),
        toolCapabilitiesJson: stringifyJson(input.toolCapabilities ?? []),
      },
    });
    return mapAgentProfile(row);
  }

  async update(id: string, input: UpdateAgentProfileRequest): Promise<AgentProfile> {
    const existing = await prisma.agentProfile.findFirst({
      where: {
        OR: [
          { id },
          { key: id },
        ],
      },
    });
    if (!existing) {
      throw new AppError("AgentProfile 不存在。", 404);
    }

    const allowedNodeTypes = input.allowedNodeTypes
      ? assertAllowedNodeTypes(input.allowedNodeTypes)
      : parseJson<AgentProfileNodeType[]>(existing.allowedNodeTypesJson, []);

    const row = await prisma.agentProfile.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.defaultModelRoute !== undefined ? { defaultModelRoute: input.defaultModelRoute } : {}),
        ...(input.defaultPromptAssetKey !== undefined ? { defaultPromptAssetKey: input.defaultPromptAssetKey } : {}),
        ...(input.allowedNodeTypes !== undefined ? { allowedNodeTypesJson: stringifyJson(allowedNodeTypes) } : {}),
        ...(input.toolCapabilities !== undefined ? { toolCapabilitiesJson: stringifyJson(input.toolCapabilities) } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });
    return mapAgentProfile(row);
  }
}

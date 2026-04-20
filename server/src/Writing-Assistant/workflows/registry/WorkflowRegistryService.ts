import type {
  CreateWorkflowTemplateRequest,
  PublishWorkflowTemplateRequest,
  UpdateWorkflowTemplateRequest,
  WorkflowTemplate,
  WorkflowTemplateSummary,
  WorkflowVersion,
} from "@ai-novel/shared/types/Writing-Assistant/workflow";
import { AppError } from "../../../middleware/errorHandler";
import { validateWorkflowDefinition } from "../schemas/workflowSchema";
import { WorkflowTemplateRepo } from "../services/workflowTemplateRepo";
import { WorkflowSeedService } from "../services/workflowSeedService";
import {
  mapWorkflowTemplate,
  mapWorkflowTemplateSummary,
  mapWorkflowVersion,
  stringifyJson,
} from "../workflow.shared";

export class WorkflowRegistryService {
  constructor(
    private readonly repo = new WorkflowTemplateRepo(),
    private readonly seedService = new WorkflowSeedService(),
  ) {}

  async listTemplates(): Promise<WorkflowTemplateSummary[]> {
    await this.seedService.ensureSystemTemplates();
    const rows = await this.repo.list();
    return rows.map((row): WorkflowTemplateSummary => mapWorkflowTemplateSummary(row));
  }

  async getTemplate(id: string): Promise<WorkflowTemplate> {
    await this.seedService.ensureSystemTemplates();
    const row = await this.repo.findById(id);
    if (!row) {
      throw new AppError("WorkflowTemplate 不存在。", 404);
    }
    return mapWorkflowTemplate(row);
  }

  async createTemplate(input: CreateWorkflowTemplateRequest, options?: {
    scope?: "system" | "user";
    isSystem?: boolean;
  }): Promise<WorkflowTemplate> {
    const definition = validateWorkflowDefinition(input.definition);
    const row = await this.repo.create({
      key: input.key,
      name: input.name,
      description: input.description ?? null,
      scope: options?.scope ?? "user",
      isSystem: options?.isSystem ?? false,
      tagsJson: stringifyJson(input.tags ?? definition.tags ?? []),
      draftDefinitionJson: stringifyJson(definition),
      publishedDefinitionJson: null,
      status: "draft",
      latestVersion: null,
      publishedVersionId: null,
    });
    return mapWorkflowTemplate(row);
  }

  async updateDraft(id: string, input: UpdateWorkflowTemplateRequest): Promise<WorkflowTemplate> {
    const existing = await this.repo.findById(id);
    if (!existing) {
      throw new AppError("WorkflowTemplate 不存在。", 404);
    }
    if (existing.status === "published") {
      throw new AppError("已发布模板不可直接覆写，请先基于草稿更新后再发布。", 409);
    }

    const definition = validateWorkflowDefinition(input.definition);
    const row = await this.repo.update(existing.id, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.tags !== undefined ? { tagsJson: stringifyJson(input.tags) } : {}),
      draftDefinitionJson: stringifyJson(definition),
      status: "draft",
    });
    return mapWorkflowTemplate(row as Parameters<typeof mapWorkflowTemplate>[0]);
  }

  async publishTemplate(id: string, input?: PublishWorkflowTemplateRequest): Promise<WorkflowVersion> {
    const existing = await this.repo.findById(id);
    if (!existing) {
      throw new AppError("WorkflowTemplate 不存在。", 404);
    }
    const definition = validateWorkflowDefinition(JSON.parse(existing.draftDefinitionJson));
    const nextVersion = (existing.latestVersion ?? 0) + 1;
    const version = await this.repo.createVersion({
      templateId: existing.id,
      version: nextVersion,
      definitionJson: stringifyJson(definition),
      note: input?.note ?? null,
    });
    await this.repo.update(existing.id, {
      status: "published",
      latestVersion: nextVersion,
      publishedDefinitionJson: stringifyJson(definition),
      publishedVersionId: version.id,
    });
    return mapWorkflowVersion(version);
  }
}

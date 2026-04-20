import type { WorkflowDefinition } from "@ai-novel/shared/types/Writing-Assistant/workflow";
import { prisma } from "../../../db/prisma";
import standardNovelFlow from "../templates/system/standard-novel-flow.json";
import { validateWorkflowDefinition } from "../schemas/workflowSchema";
import { stringifyJson } from "../workflow.shared";

const SYSTEM_TEMPLATE_KEY = "system_standard_novel_phase1";

export class WorkflowSeedService {
  async ensureSystemTemplates(): Promise<void> {
    const definition = validateWorkflowDefinition(standardNovelFlow as WorkflowDefinition);
    const existing = await prisma.workflowTemplate.findUnique({
      where: { key: SYSTEM_TEMPLATE_KEY },
    });
    if (!existing) {
      const created = await prisma.workflowTemplate.create({
        data: {
          key: SYSTEM_TEMPLATE_KEY,
          name: definition.name,
          description: definition.description ?? null,
          scope: "system",
          status: "published",
          isSystem: true,
          tagsJson: stringifyJson(definition.tags ?? []),
          draftDefinitionJson: stringifyJson(definition),
          publishedDefinitionJson: stringifyJson(definition),
          latestVersion: 1,
        },
      });
      const version = await prisma.workflowVersion.create({
        data: {
          templateId: created.id,
          version: 1,
          definitionJson: stringifyJson(definition),
          note: "system bootstrap",
        },
      });
      await prisma.workflowTemplate.update({
        where: { id: created.id },
        data: {
          publishedVersionId: version.id,
        },
      });
      return;
    }

    await prisma.workflowTemplate.update({
      where: { id: existing.id },
      data: {
        name: definition.name,
        description: definition.description ?? null,
        scope: "system",
        status: existing.latestVersion ? "published" : existing.status,
        isSystem: true,
        tagsJson: stringifyJson(definition.tags ?? []),
        draftDefinitionJson: stringifyJson(definition),
        ...(existing.publishedDefinitionJson ? {} : { publishedDefinitionJson: stringifyJson(definition) }),
      },
    });

    const latestVersion = await prisma.workflowVersion.findFirst({
      where: { templateId: existing.id },
      orderBy: { version: "desc" },
    });
    if (!latestVersion) {
      const version = await prisma.workflowVersion.create({
        data: {
          templateId: existing.id,
          version: 1,
          definitionJson: stringifyJson(definition),
          note: "system bootstrap",
        },
      });
      await prisma.workflowTemplate.update({
        where: { id: existing.id },
        data: {
          latestVersion: 1,
          status: "published",
          publishedVersionId: version.id,
          publishedDefinitionJson: stringifyJson(definition),
        },
      });
    }
  }
}

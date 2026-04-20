import { prisma } from "../../../db/prisma";

export class WorkflowTemplateRepo {
  list() {
    return prisma.workflowTemplate.findMany({
      orderBy: [
        { isSystem: "desc" },
        { updatedAt: "desc" },
      ],
    });
  }

  findById(id: string) {
    return prisma.workflowTemplate.findFirst({
      where: {
        OR: [
          { id },
          { key: id },
        ],
      },
    });
  }

  create(data: {
    key: string;
    name: string;
    description?: string | null;
    scope: "system" | "user";
    isSystem?: boolean;
    tagsJson?: string | null;
    draftDefinitionJson: string;
    publishedDefinitionJson?: string | null;
    status?: "draft" | "published";
    latestVersion?: number | null;
    publishedVersionId?: string | null;
  }) {
    return prisma.workflowTemplate.create({ data });
  }

  update(id: string, data: Record<string, unknown>) {
    return prisma.workflowTemplate.update({
      where: { id },
      data,
    });
  }

  createVersion(data: {
    templateId: string;
    version: number;
    definitionJson: string;
    note?: string | null;
  }) {
    return prisma.workflowVersion.create({ data });
  }

  listVersions(templateId: string) {
    return prisma.workflowVersion.findMany({
      where: { templateId },
      orderBy: { version: "desc" },
    });
  }
}

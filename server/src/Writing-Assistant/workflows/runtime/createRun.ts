import { prisma } from "../../../db/prisma";

export async function createRun(input: {
  templateId: string;
  workflowVersionId?: string | null;
  templateName: string;
  currentNodeId: string;
  projectId?: string | null;
  runtimePromptOverride?: string | null;
  inputJson?: string | null;
  timelineJson?: string | null;
}) {
  return prisma.workflowRun.create({
    data: {
      templateId: input.templateId,
      workflowVersionId: input.workflowVersionId ?? null,
      templateName: input.templateName,
      currentNodeId: input.currentNodeId,
      projectId: input.projectId ?? null,
      runtimePromptOverride: input.runtimePromptOverride ?? null,
      inputJson: input.inputJson ?? null,
      timelineJson: input.timelineJson ?? null,
      status: "pending",
    },
  });
}

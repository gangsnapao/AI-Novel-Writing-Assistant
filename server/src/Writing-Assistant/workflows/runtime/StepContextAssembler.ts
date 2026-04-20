import type { WorkflowInputPolicy, WorkflowRunStep } from "@ai-novel/shared/types/Writing-Assistant/workflow";

export interface StepContextAssemblerInput {
  inputPolicy: WorkflowInputPolicy;
  runInput?: Record<string, unknown> | null;
  priorSteps: WorkflowRunStep[];
}

function buildPreviousOutputs(priorSteps: WorkflowRunStep[]): Record<string, unknown> {
  const outputByNodeId: Record<string, unknown> = {};
  for (const step of priorSteps) {
    if (step.outputSnapshot && step.status === "completed") {
      outputByNodeId[step.nodeId] = step.outputSnapshot;
    }
  }
  return outputByNodeId;
}

export class StepContextAssembler {
  assemble(input: StepContextAssemblerInput): Record<string, unknown> {
    const runInput = input.runInput ?? {};
    const previousOutputs = buildPreviousOutputs(input.priorSteps);

    switch (input.inputPolicy) {
      case "project_brief_only":
        return {
          projectBrief: runInput.projectBrief ?? runInput.brief ?? runInput.idea ?? runInput,
        };
      case "idea_plus_project_context":
        return {
          idea: runInput.idea ?? runInput.storyInput ?? null,
          projectContext: runInput.projectContext ?? runInput,
          previousOutputs,
        };
      case "world_plus_story_frame":
        return {
          idea: runInput.idea ?? runInput.storyInput ?? null,
          storyFrame: previousOutputs.idea_refine ?? runInput.storyFrame ?? null,
          worldContext: runInput.worldContext ?? null,
          previousOutputs,
        };
      case "chapter_context_only":
        return {
          chapterContext: runInput.chapterContext ?? null,
          previousOutputs,
        };
      case "full_project_context":
      default:
        return {
          runInput,
          previousOutputs,
        };
    }
  }
}

import type { WorkflowDefinition, WorkflowTemplate } from "@ai-novel/shared/types/Writing-Assistant/workflow";

export interface WorkflowDraftState {
  id?: string;
  key: string;
  name: string;
  description: string;
  tagsText: string;
  definition: WorkflowDefinition;
  definitionText: string;
  isDefinitionTextValid: boolean;
  isNew: boolean;
  isSystem: boolean;
  status?: string;
}

export function createDefaultWorkflowDefinition(): WorkflowDefinition {
  return {
    name: "新的工作流",
    description: "请在这里描述该流程负责的创作阶段。",
    entryNodeId: "idea_refine",
    exitNodeIds: ["review_gate"],
    tags: ["custom", "draft"],
    nodes: [
      {
        id: "idea_refine",
        name: "灵感整理",
        type: "llm_task",
        agentId: "planner_agent",
        promptAssetKey: "workflow.idea_refine@v1",
        inputPolicy: "idea_plus_project_context",
        reviewPolicy: "none",
      },
      {
        id: "world_build",
        name: "世界搭建",
        type: "llm_task",
        agentId: "world_agent",
        promptAssetKey: "workflow.world_build@v1",
        inputPolicy: "world_plus_story_frame",
        reviewPolicy: "none",
      },
      {
        id: "review_gate",
        name: "人工审核",
        type: "review_gate",
        agentId: "critic_agent",
        inputPolicy: "full_project_context",
        reviewPolicy: "required",
      },
    ],
    edges: [
      {
        id: "edge_idea_to_world",
        source: "idea_refine",
        target: "world_build",
        condition: "success",
      },
      {
        id: "edge_world_to_review",
        source: "world_build",
        target: "review_gate",
        condition: "success",
      },
    ],
  };
}

export function stringifyPretty(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

export function parseTags(tagsText: string): string[] {
  return tagsText
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

export function createWorkflowKeySeed(name: string): string {
  const normalized = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_+/g, "_");

  return normalized || "custom_workflow";
}

export function syncDefinitionMeta(
  definition: WorkflowDefinition,
  meta: { name: string; description: string; tagsText: string },
): WorkflowDefinition {
  return {
    ...definition,
    name: meta.name.trim() || definition.name,
    description: meta.description.trim() || undefined,
    tags: parseTags(meta.tagsText),
  };
}

export function buildDraftState(template?: WorkflowTemplate | null): WorkflowDraftState {
  const definition = template?.draftDefinition ?? template?.publishedDefinition ?? createDefaultWorkflowDefinition();
  const nextDefinition = syncDefinitionMeta(definition, {
    name: template?.name ?? definition.name,
    description: template?.description ?? definition.description ?? "",
    tagsText: (template?.tags ?? definition.tags ?? []).join(", "),
  });

  return {
    id: template?.id,
    key: template?.key ?? "",
    name: template?.name ?? nextDefinition.name,
    description: template?.description ?? nextDefinition.description ?? "",
    tagsText: (template?.tags ?? nextDefinition.tags ?? []).join(", "),
    definition: nextDefinition,
    definitionText: stringifyPretty(nextDefinition),
    isDefinitionTextValid: true,
    isNew: !template,
    isSystem: template?.isSystem ?? false,
    status: template?.status,
  };
}

export function cloneDraftState(source: WorkflowDraftState): WorkflowDraftState {
  const suffix = Date.now().toString().slice(-6);
  return {
    ...source,
    id: undefined,
    key: source.key ? `${source.key}_copy_${suffix}` : `workflow_copy_${suffix}`,
    name: source.name ? `${source.name} 副本` : "新的工作流副本",
    definition: {
      ...source.definition,
      name: source.name ? `${source.name} 副本` : "新的工作流副本",
    },
    definitionText: stringifyPretty({
      ...source.definition,
      name: source.name ? `${source.name} 副本` : "新的工作流副本",
    }),
    isDefinitionTextValid: true,
    isNew: true,
    isSystem: false,
    status: "draft",
  };
}

export function serializeWorkflowDraft(draft: WorkflowDraftState): string {
  return JSON.stringify({
    id: draft.id ?? null,
    key: draft.key,
    name: draft.name,
    description: draft.description,
    tagsText: draft.tagsText,
    definition: draft.definition,
    definitionText: draft.definitionText,
    isDefinitionTextValid: draft.isDefinitionTextValid,
    isNew: draft.isNew,
    isSystem: draft.isSystem,
    status: draft.status ?? null,
  });
}

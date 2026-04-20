import type {
  WorkflowDefinition,
  WorkflowRun,
  WorkflowRunDetail,
  WorkflowSavedResult,
  WorkflowRunStep,
  WorkflowTemplate,
  WorkflowTemplateSummary,
  WorkflowVersion,
} from "@ai-novel/shared/types/Writing-Assistant/workflow";
import type { ReviewRecord } from "@ai-novel/shared/types/Writing-Assistant/review";
import type { WritingAssistantAssetPackage } from "@ai-novel/shared/types/Writing-Assistant/assetTransfer";

export function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw?.trim()) {
    return fallback;
  }
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function stringifyJson(value: unknown): string {
  return JSON.stringify(value ?? null);
}

export function mapWorkflowTemplateSummary(row: {
  id: string;
  key: string;
  name: string;
  description: string | null;
  scope: "system" | "user";
  status: "draft" | "published";
  isSystem: boolean;
  latestVersion: number | null;
  tagsJson: string | null;
  createdAt: Date;
  updatedAt: Date;
}): WorkflowTemplateSummary {
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    description: row.description,
    scope: row.scope,
    status: row.status,
    isSystem: row.isSystem,
    latestVersion: row.latestVersion,
    tags: parseJson<string[]>(row.tagsJson, []),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapWorkflowTemplate(row: {
  id: string;
  key: string;
  name: string;
  description: string | null;
  scope: "system" | "user";
  status: "draft" | "published";
  isSystem: boolean;
  latestVersion: number | null;
  tagsJson: string | null;
  draftDefinitionJson: string;
  publishedDefinitionJson: string | null;
  createdAt: Date;
  updatedAt: Date;
}): WorkflowTemplate {
  return {
    ...mapWorkflowTemplateSummary(row),
    draftDefinition: parseJson<WorkflowDefinition | null>(row.draftDefinitionJson, null),
    publishedDefinition: parseJson<WorkflowDefinition | null>(row.publishedDefinitionJson, null),
  };
}

export function mapWorkflowVersion(row: {
  id: string;
  templateId: string;
  version: number;
  definitionJson: string;
  createdAt: Date;
}): WorkflowVersion {
  return {
    id: row.id,
    templateId: row.templateId,
    version: row.version,
    definition: parseJson<WorkflowDefinition>(row.definitionJson, {
      name: "",
      nodes: [],
      edges: [],
      entryNodeId: "",
    }),
    createdAt: row.createdAt.toISOString(),
  };
}

export function mapWorkflowRun(row: {
  id: string;
  templateId: string;
  workflowVersionId: string | null;
  status: WorkflowRun["status"];
  templateName: string;
  currentNodeId: string | null;
  projectId: string | null;
  runtimePromptOverride: string | null;
  inputJson: string | null;
  outputJson: string | null;
  timelineJson: string | null;
  error: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): WorkflowRun {
  return {
    id: row.id,
    templateId: row.templateId,
    workflowVersionId: row.workflowVersionId,
    status: row.status,
    templateName: row.templateName,
    currentNodeId: row.currentNodeId,
    projectId: row.projectId,
    runtimePromptOverride: row.runtimePromptOverride,
    input: parseJson<Record<string, unknown> | null>(row.inputJson, null),
    output: parseJson<Record<string, unknown> | null>(row.outputJson, null),
    timeline: parseJson<Array<Record<string, unknown>>>(row.timelineJson, []),
    error: row.error,
    startedAt: row.startedAt?.toISOString() ?? null,
    finishedAt: row.finishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapWorkflowRunStep(row: {
  id: string;
  runId: string;
  seq: number;
  nodeId: string;
  nodeName: string;
  nodeType: WorkflowRunStep["nodeType"];
  status: WorkflowRunStep["status"];
  agentProfileId: string | null;
  promptBindingId: string | null;
  inputPolicy: WorkflowRunStep["inputPolicy"];
  reviewPolicy: WorkflowRunStep["reviewPolicy"];
  inputSnapshotJson: string | null;
  outputSnapshotJson: string | null;
  composedPrompt: string | null;
  composedPromptMetaJson: string | null;
  provider: string | null;
  model: string | null;
  summary: string | null;
  issuesJson: string | null;
  error: string | null;
  retryCount: number;
  startedAt: Date | null;
  finishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): WorkflowRunStep {
  return {
    id: row.id,
    runId: row.runId,
    seq: row.seq,
    nodeId: row.nodeId,
    nodeName: row.nodeName,
    nodeType: row.nodeType,
    status: row.status,
    agentProfileId: row.agentProfileId,
    promptBindingId: row.promptBindingId,
    inputPolicy: row.inputPolicy,
    reviewPolicy: row.reviewPolicy,
    inputSnapshot: parseJson<Record<string, unknown> | null>(row.inputSnapshotJson, null),
    outputSnapshot: parseJson<Record<string, unknown> | null>(row.outputSnapshotJson, null),
    composedPrompt: row.composedPrompt,
    composedPromptMeta: parseJson<Record<string, unknown> | null>(row.composedPromptMetaJson, null),
    provider: row.provider,
    model: row.model,
    summary: row.summary,
    issues: parseJson<string[]>(row.issuesJson, []),
    error: row.error,
    retryCount: row.retryCount,
    startedAt: row.startedAt?.toISOString() ?? null,
    finishedAt: row.finishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function mapWorkflowRunDetail(
  run: Parameters<typeof mapWorkflowRun>[0],
  steps: Array<Parameters<typeof mapWorkflowRunStep>[0]>,
  reviews: ReviewRecord[] = [],
  savedResults: WorkflowSavedResult[] = [],
  assetPackages: WritingAssistantAssetPackage[] = [],
): WorkflowRunDetail {
  return {
    run: mapWorkflowRun(run),
    steps: steps.map((step) => mapWorkflowRunStep(step)),
    reviews,
    savedResults,
    assetPackages,
  };
}

export function mapWorkflowSavedResult(row: {
  id: string;
  runId: string;
  stepId: string;
  stepSeq: number;
  stepNodeId: string;
  stepNodeName: string;
  agentProfileId: string | null;
  title: string;
  note: string | null;
  summary: string | null;
  outputSnapshotJson: string | null;
  composedPrompt: string | null;
  createdAt: Date;
  updatedAt: Date;
}): WorkflowSavedResult {
  return {
    id: row.id,
    runId: row.runId,
    stepId: row.stepId,
    stepSeq: row.stepSeq,
    stepNodeId: row.stepNodeId,
    stepNodeName: row.stepNodeName,
    agentProfileId: row.agentProfileId,
    title: row.title,
    note: row.note,
    summary: row.summary,
    outputSnapshot: parseJson<Record<string, unknown> | null>(row.outputSnapshotJson, null),
    composedPrompt: row.composedPrompt,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

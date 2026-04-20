export const PROMPT_TEMPLATE_SCOPES = ["system", "user"] as const;
export type PromptTemplateScope = typeof PROMPT_TEMPLATE_SCOPES[number];

export const PROMPT_TEMPLATE_STATUSES = ["active", "disabled"] as const;
export type PromptTemplateStatus = typeof PROMPT_TEMPLATE_STATUSES[number];

export const PROMPT_BINDING_TARGET_TYPES = ["agent", "workflow_node", "project"] as const;
export type PromptBindingTargetType = typeof PROMPT_BINDING_TARGET_TYPES[number];

export interface PromptTemplate {
  id: string;
  key?: string | null;
  name: string;
  description?: string | null;
  scope: PromptTemplateScope;
  status: PromptTemplateStatus;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface PromptBinding {
  id: string;
  promptTemplateId: string;
  targetType: PromptBindingTargetType;
  targetId: string;
  enabled: boolean;
  priority: number;
  createdAt: string;
  updatedAt: string;
}

export interface PromptComposeSource {
  layer: "system" | "agent" | "workflow_node" | "project" | "runtime_override";
  label: string;
  scope: "registry" | "binding" | "runtime";
  promptTemplateId?: string | null;
  promptKey?: string | null;
  version?: string | null;
  priority: number;
}

export interface ComposedPromptPreview {
  content: string;
  sources: PromptComposeSource[];
}

export interface CreatePromptTemplateRequest {
  key?: string;
  name: string;
  description?: string;
  content: string;
  status?: PromptTemplateStatus;
}

export interface UpdatePromptTemplateRequest {
  name?: string;
  description?: string | null;
  content?: string;
  status?: PromptTemplateStatus;
}

export interface BindPromptTemplateRequest {
  targetType: PromptBindingTargetType;
  targetId: string;
  enabled?: boolean;
  priority?: number;
}

export interface UpdatePromptBindingRequest {
  enabled?: boolean;
  priority?: number;
}

export interface PreviewComposedPromptRequest {
  agentId?: string;
  workflowNodeId?: string;
  projectId?: string;
  runtimeOverride?: string;
}

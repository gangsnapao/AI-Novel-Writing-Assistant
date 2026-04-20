import type { WorkflowInputPolicy } from "@ai-novel/shared/types/Writing-Assistant/workflow";

export const CONTEXT_POLICY_LABELS: Record<WorkflowInputPolicy, string> = {
  project_brief_only: "仅项目简报",
  idea_plus_project_context: "灵感 + 项目上下文",
  world_plus_story_frame: "世界观 + 故事框架",
  full_project_context: "完整项目上下文",
  chapter_context_only: "仅章节上下文",
};

import type { ComposedPromptPreview, PromptComposeSource } from "@ai-novel/shared/types/Writing-Assistant/prompting";

export function composePromptMeta(content: string, sources: PromptComposeSource[]): ComposedPromptPreview {
  return {
    content,
    sources,
  };
}

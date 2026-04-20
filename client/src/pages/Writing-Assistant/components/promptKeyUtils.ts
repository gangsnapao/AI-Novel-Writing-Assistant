import type { PromptTemplate } from "@ai-novel/shared/types/Writing-Assistant/prompting";

export function createPromptKeySeed(name: string): string {
  const normalized = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .replace(/\.{2,}/g, ".");

  return normalized || "custom.prompt";
}

export function suggestAvailablePromptKey(
  prompts: PromptTemplate[],
  requestedKey: string,
): string {
  const normalizedRequestedKey = requestedKey.trim();
  const existingKeys = new Set(
    prompts
      .map((prompt) => prompt.key?.trim())
      .filter((key): key is string => Boolean(key)),
  );

  if (!normalizedRequestedKey || !existingKeys.has(normalizedRequestedKey)) {
    return normalizedRequestedKey;
  }

  const versionMatch = normalizedRequestedKey.match(/^(.*)@v(\d+)$/i);
  const baseKey = versionMatch?.[1]?.trim() || normalizedRequestedKey;
  const startVersion = versionMatch ? Number(versionMatch[2]) : 1;

  let nextVersion = Number.isFinite(startVersion) ? startVersion + 1 : 2;
  let candidate = `${baseKey}@v${nextVersion}`;
  while (existingKeys.has(candidate)) {
    nextVersion += 1;
    candidate = `${baseKey}@v${nextVersion}`;
  }

  return candidate;
}

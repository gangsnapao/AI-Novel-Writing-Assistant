import { z } from "zod";
import type { WritingAssistantAssetType } from "@ai-novel/shared/types/Writing-Assistant/assetTransfer";

const looseRecordSchema = z.record(z.string(), z.unknown());

const worldDraftSchema = z.object({
  name: z.string().optional(),
  description: z.string().optional(),
  worldType: z.string().optional(),
  axioms: z.string().optional(),
  background: z.string().optional(),
  geography: z.string().optional(),
  cultures: z.string().optional(),
  magicSystem: z.string().optional(),
  politics: z.string().optional(),
  races: z.string().optional(),
  religions: z.string().optional(),
  technology: z.string().optional(),
  conflicts: z.string().optional(),
  history: z.string().optional(),
  economy: z.string().optional(),
  factions: z.string().optional(),
}).passthrough();

const characterDraftSchema = z.object({
  name: z.string().optional(),
  role: z.string().optional(),
  gender: z.string().optional(),
  personality: z.string().optional(),
  background: z.string().optional(),
  development: z.string().optional(),
  currentState: z.string().optional(),
  currentGoal: z.string().optional(),
}).passthrough();

const chapterDraftSchema = z.object({
  title: z.string().optional(),
  content: z.string().optional(),
  order: z.number().int().optional(),
  summary: z.string().optional(),
  hook: z.string().optional(),
}).passthrough();

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function asRecordArray(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => item !== null);
}

function findFirstObjectArray(
  source: Record<string, unknown>,
  candidates: string[],
): Record<string, unknown>[] {
  for (const key of candidates) {
    const rows = asRecordArray(source[key]);
    if (rows.length > 0) {
      return rows;
    }
  }
  return [];
}

function normalizeWorldDraft(source: Record<string, unknown>): Record<string, unknown> {
  const direct = worldDraftSchema.safeParse(source);
  if (direct.success) {
    return direct.data;
  }

  const nestedCandidates = ["world", "worldDraft", "setting"];
  for (const key of nestedCandidates) {
    const nested = asRecord(source[key]);
    if (!nested) {
      continue;
    }
    const parsed = worldDraftSchema.safeParse(nested);
    if (parsed.success) {
      return parsed.data;
    }
  }

  return source;
}

function normalizeCharacterDraft(source: Record<string, unknown>): Record<string, unknown> {
  const direct = characterDraftSchema.safeParse(source);
  if (direct.success && direct.data.name) {
    return { characters: [direct.data] };
  }

  const nestedRows = findFirstObjectArray(source, [
    "characters",
    "characterCards",
    "cast",
    "roles",
  ]);
  if (nestedRows.length > 0) {
    return {
      characters: nestedRows
        .map((row) => characterDraftSchema.safeParse(row))
        .filter((result) => result.success)
        .map((result) => result.data),
    };
  }

  return { characters: [source] };
}

function normalizeChapterDraft(source: Record<string, unknown>): Record<string, unknown> {
  const direct = chapterDraftSchema.safeParse(source);
  if (direct.success && (direct.data.title || direct.data.content)) {
    return direct.data;
  }

  const nestedCandidates = ["chapter", "chapterDraft", "draft"];
  for (const key of nestedCandidates) {
    const nested = asRecord(source[key]);
    if (!nested) {
      continue;
    }
    const parsed = chapterDraftSchema.safeParse(nested);
    if (parsed.success) {
      return parsed.data;
    }
  }

  const chapterRows = findFirstObjectArray(source, ["chapters"]);
  if (chapterRows.length > 0) {
    const parsed = chapterDraftSchema.safeParse(chapterRows[0]);
    if (parsed.success) {
      return {
        ...parsed.data,
        chapters: chapterRows.map((row) => looseRecordSchema.parse(row)),
      };
    }
    return {
      chapters: chapterRows.map((row) => looseRecordSchema.parse(row)),
    };
  }

  return source;
}

export function normalizeAssetDraft(
  assetType: WritingAssistantAssetType,
  outputSnapshot: Record<string, unknown> | null,
): Record<string, unknown> | null {
  if (!outputSnapshot) {
    return null;
  }

  switch (assetType) {
    case "world_package":
      return normalizeWorldDraft(outputSnapshot);
    case "character_package":
      return normalizeCharacterDraft(outputSnapshot);
    case "chapter_package":
      return normalizeChapterDraft(outputSnapshot);
    default:
      return outputSnapshot;
  }
}

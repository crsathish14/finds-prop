import { z } from "zod";

/** The saved report of one chat, as the admin screen reads it (the database function `admin_ai_problem_reports`). */
const problemSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  expiresAt: z.string(),
  builderName: z.string().nullable(),
  projectName: z.string().nullable(),
  projectId: z.string().nullable(),
  messages: z.array(z.object({ role: z.enum(["builder", "ai"]), text: z.string() })),
  filled: z.record(z.string(), z.unknown()),
  adminNote: z.string().nullable(),
  resolvedAt: z.string().nullable(),
});
export type AiProblemView = z.infer<typeof problemSchema>;

/** Reads the function's answer; a row that does not fit is left out rather than shown wrongly. */
export function toProblemViews(data: unknown): AiProblemView[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((row) => {
    const parsed = problemSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}

/** One person's use of the builder AI in the window (the database function `admin_builder_ai_usage`). */
const usageSchema = z.object({
  userId: z.string(),
  builderId: z.string().nullable(),
  builderName: z.string().nullable(),
  calls: z.number(),
  fillCalls: z.number(),
  chatCalls: z.number(),
  chats: z.number(),
  inputTokens: z.number(),
  cachedInputTokens: z.number(),
  outputTokens: z.number(),
  badEndings: z.number(),
  lastAt: z.string().nullable(),
  busiestHour: z.number().nullable(),
  reasons: z.record(z.string(), z.number()),
  blocked: z.boolean(),
});
export type AiUsageView = z.infer<typeof usageSchema>;

export function toUsageViews(data: unknown): AiUsageView[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((row) => {
    const parsed = usageSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}

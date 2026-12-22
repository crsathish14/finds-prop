import "server-only";
import { chooseAiProvider, type AiProvider } from "@/server/ai";
import { ActionError } from "@/server/actions/normalise-error";
import { writeAiUsage } from "@/server/audit/ai-usage";
import { env } from "@/server/env";
import { logger } from "@/server/logger";
import { assertFillModel, fillFromText, type FillRun } from "./ai-fill-run";
import { FILL_PROMPT_VERSION, type FillDone } from "./ai-fill-schema";

/**
 * One AI fill-in request, from the action to the usage row (ADR-257). The rate limit (10 a day) has already been
 * counted by `defineAction` before this runs, so a refused call never reaches the model. The pieces that touch the
 * outside world come in as `deps`, so a test runs the whole path with the fake provider and no database.
 */
export interface FillDeps {
  readonly enabled: () => boolean;
  readonly provider: () => AiProvider;
  readonly model: () => string | undefined;
  readonly providerName: () => string | undefined;
  readonly recordUsage: (row: Parameters<typeof writeAiUsage>[0]) => Promise<void>;
  readonly now: () => Date;
}

export const realFillDeps: FillDeps = {
  enabled: () => env.FLAG_BUILDER_AI,
  provider: () => chooseAiProvider(env.AI_PROVIDER ?? ""),
  model: () => env.AI_MODEL,
  providerName: () => env.AI_PROVIDER,
  recordUsage: writeAiUsage,
  now: () => new Date(),
};

export async function runFillRequest(
  input: { text: string; userId: string; requestId: string },
  deps: FillDeps = realFillDeps,
): Promise<FillDone> {
  // Off: the feature does not exist (a hand-made call finds nothing).
  if (!deps.enabled()) throw new ActionError("NOT_FOUND", "Not found");
  assertFillModel(deps.providerName(), deps.model());
  const at = deps.now();
  let run: FillRun;
  try {
    run = await fillFromText({ provider: deps.provider(), text: input.text });
  } catch (error) {
    // A provider that cannot be made (a missing key): calm failure, the steps still work.
    logger.warn("builder ai fill could not start", { error });
    return { status: "failed", values: {}, marks: [] };
  }
  try {
    await deps.recordUsage({
      requestId: input.requestId,
      at: at.toISOString(),
      caller: "signed_in",
      userId: input.userId,
      visitorHash: null,
      provider: deps.providerName() ?? null,
      model: deps.model() ?? null,
      promptVersion: FILL_PROMPT_VERSION,
      outcome: run.usage.outcome,
      limitedBy: null,
      inputTags: [],
      outputTags: [],
      outputCounts: { boxes_kept: run.usage.boxesKept, boxes_dropped: run.usage.boxesDropped },
      numberUngrounded: 0,
      rounds: run.usage.rounds,
      retried: false,
      toolCallsPerRound: [run.done.status === "failed" ? 0 : 1],
      toolsRan: [],
      inputTokens: run.usage.inputTokens,
      outputTokens: run.usage.outputTokens,
      cachedInputTokens: run.usage.cachedInputTokens,
      webSearches: 0,
      agentLimit: null,
      fallbackReason: run.usage.failureKind?.replace(/[^a-z_]/gu, "_") ?? null,
      durationMs: run.usage.durationMs,
      chatId: null,
      topic: "builder_fill",
      noMatch: null,
    });
  } catch (error) {
    // A failed write never changes what the builder gets.
    logger.warn("builder ai fill usage row not written", { error });
  }
  return run.done;
}

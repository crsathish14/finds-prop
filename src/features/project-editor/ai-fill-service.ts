import "server-only";
import { chooseAiProvider, type AiProvider } from "@/server/ai";
import { ActionError } from "@/server/actions/normalise-error";
import { writeAiUsage } from "@/server/audit/ai-usage";
import { env } from "@/server/env";
import { logger } from "@/server/logger";
import {
  aiUploadPathOk,
  checkPdf,
  cleanBrochureText,
  FILL_PDF_PROMPT_VERSION,
} from "./ai-fill-pdf";
import { assertFillModel, fillFromPdf, fillFromText, type FillRun } from "./ai-fill-run";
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

/** What a usage row is written from: a run's numbers and how it ended (a refused call has no model run, only the numbers). */
export interface UsageSource {
  readonly done: { readonly status: string };
  readonly usage: FillRun["usage"];
}

/**
 * One row of numbers, never text (R-BE-10). A failed write is logged and never changes what the builder gets. The chat
 * (ADR-259) writes its rows here too, with its own topic, its chat id and, when a limit stopped the turn, the limit's name.
 */
export async function writeUsage(
  deps: FillDeps,
  input: {
    requestId: string;
    userId: string;
    at: Date;
    promptVersion: string;
    topic?: string;
    chatId?: string | null;
    limitedBy?: string | null;
  },
  run: UsageSource,
): Promise<void> {
  try {
    await deps.recordUsage({
      requestId: input.requestId,
      at: input.at.toISOString(),
      caller: "signed_in",
      userId: input.userId,
      visitorHash: null,
      provider: deps.providerName() ?? null,
      model: deps.model() ?? null,
      promptVersion: input.promptVersion,
      outcome: run.usage.outcome,
      limitedBy: input.limitedBy ?? null,
      inputTags: [],
      outputTags: [],
      outputCounts: { boxes_kept: run.usage.boxesKept, boxes_dropped: run.usage.boxesDropped },
      numberUngrounded: 0,
      rounds: run.usage.rounds,
      retried: false,
      toolCallsPerRound: [run.usage.rounds === 0 || run.done.status === "failed" ? 0 : 1],
      toolsRan: [],
      inputTokens: run.usage.inputTokens,
      outputTokens: run.usage.outputTokens,
      cachedInputTokens: run.usage.cachedInputTokens,
      webSearches: 0,
      agentLimit: null,
      fallbackReason: run.usage.failureKind?.replace(/[^a-z_]/gu, "_") ?? null,
      durationMs: run.usage.durationMs,
      chatId: input.chatId ?? null,
      topic: input.topic ?? "builder_fill",
      noMatch: null,
    });
  } catch (error) {
    logger.warn("builder ai fill usage row not written", { error });
  }
}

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
  await writeUsage(
    deps,
    { requestId: input.requestId, userId: input.userId, at, promptVersion: FILL_PROMPT_VERSION },
    run,
  );
  return run.done;
}

/**
 * What a brochure fill-in needs from storage: read the person's own temporary file, and delete it. The real ones use the
 * signed-in person's own session (the bucket's policies let only them see their folder); a test gives its own.
 */
export interface PdfFillDeps extends FillDeps {
  readonly readUpload: (path: string) => Promise<Uint8Array | null>;
  readonly removeUpload: (path: string) => Promise<void>;
}

/**
 * One brochure fill-in (ADR-258). The browser has already put the PDF in its own folder of the private bucket and sent
 * only the path. Order: the flag, the path (a path that is not the person's own is `NOT_FOUND`, and nothing is read or
 * deleted), the model check, the file, the PDF checks, one paid call, then the file is deleted whatever happened. `text` is the
 * brochure's own words as the browser read them (empty for a scan); `cleanBrochureText` makes them safe and the model gets
 * them as data, so the figure boxes can be checked against them. The day's count
 * (`builder_ai_fill`, shared with pasted text) was taken by `defineAction` before this runs.
 */
export async function runPdfFillRequest(
  input: { path: string; text?: string | undefined; userId: string; requestId: string },
  deps: PdfFillDeps,
): Promise<FillDone> {
  if (!deps.enabled()) throw new ActionError("NOT_FOUND", "Not found");
  if (!aiUploadPathOk(input.path, input.userId)) throw new ActionError("NOT_FOUND", "Not found");
  const at = deps.now();
  try {
    assertFillModel(deps.providerName(), deps.model());
    const bytes = await deps.readUpload(input.path);
    // The upload never arrived (or was already taken away): nothing was sent anywhere.
    if (bytes === null) return { status: "failed", values: {}, marks: [] };
    const checked = checkPdf(bytes);
    if (checked === "too_long") return { status: "too_long", values: {}, marks: [] };
    if (checked !== "ok") return { status: "failed", values: {}, marks: [] };
    let run: FillRun;
    try {
      run = await fillFromPdf({
        provider: deps.provider(),
        pdf: bytes,
        groundingText: cleanBrochureText(input.text),
      });
    } catch (error) {
      logger.warn("builder ai pdf fill could not start", { error });
      return { status: "failed", values: {}, marks: [] };
    }
    await writeUsage(
      deps,
      {
        requestId: input.requestId,
        userId: input.userId,
        at,
        promptVersion: FILL_PDF_PROMPT_VERSION,
      },
      run,
    );
    return run.done;
  } finally {
    // Always: the brochure is not kept. A failed delete is left to the hourly sweep (older than a day).
    try {
      await deps.removeUpload(input.path);
    } catch (error) {
      logger.warn("builder ai upload not removed", { error });
    }
  }
}

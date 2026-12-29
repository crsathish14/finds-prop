import "server-only";
import { ActionError } from "@/server/actions/normalise-error";
import { logger } from "@/server/logger";
import { maskContacts } from "./ai-chat-mask";
import { runChatTurn } from "./ai-chat-run";
import {
  CHAT_PROMPT_VERSION,
  NO_CHAT_ANSWER,
  readChatValues,
  type ChatDone,
  type ChatTurnInput,
  type ReportProblemInput,
} from "./ai-chat-schema";
import { assertFillModel } from "./ai-fill-run";
import { realFillDeps, writeUsage, type FillDeps } from "./ai-fill-service";

/**
 * One turn of the builder's AI chat, from the action to the usage row (ADR-259). Order of the checks, none of which
 * reaches the model when it says no: the flag (off, the feature does not exist), the model, whether the builder is
 * blocked, the chat's 30 calls, the day's count. A refusal writes a usage row with its reason and no cost, so the admin
 * "AI usage" screen can say why a builder was stopped. Then one paid call, never retried, and its row. The pieces that
 * touch the outside world come in as `deps`, so a test runs the whole path with the fake provider.
 */
export interface ChatDeps extends FillDeps {
  /** True when the super admin has blocked this builder from the builder AI. Throws when it cannot be found out. */
  readonly blocked: () => Promise<boolean>;
  /** Counts one call against this chat's 30; false when they are used up. */
  readonly takeChatCall: (userId: string, chatId: string, requestId: string) => Promise<boolean>;
  /** Counts one call against the builder's day; false when it is used up. */
  readonly takeDayCall: (userId: string, requestId: string) => Promise<boolean>;
}

const REFUSED_USAGE = {
  rounds: 0,
  inputTokens: 0,
  outputTokens: 0,
  cachedInputTokens: 0,
  boxesKept: 0,
  boxesDropped: 0,
  durationMs: 0,
} as const;

export async function runChatRequest(
  input: { turn: ChatTurnInput; userId: string; requestId: string },
  deps: ChatDeps,
): Promise<ChatDone> {
  if (!deps.enabled()) throw new ActionError("NOT_FOUND", "Not found");
  assertFillModel(deps.providerName(), deps.model());
  const at = deps.now();
  const base = {
    requestId: input.requestId,
    userId: input.userId,
    at,
    promptVersion: CHAT_PROMPT_VERSION,
    topic: "builder_chat",
    chatId: input.turn.chatId,
  };
  const refuse = async (
    status: ChatDone["status"],
    outcome: "limit" | "rate_limited" | "blocked",
    limitedBy: string,
  ): Promise<ChatDone> => {
    await writeUsage(
      deps,
      { ...base, limitedBy },
      { done: { status }, usage: { ...REFUSED_USAGE, outcome, failureKind: null } },
    );
    return NO_CHAT_ANSWER(status);
  };

  // The checks that decide whether a paid call may start. If one cannot be answered, the call does not start.
  try {
    if (await deps.blocked()) return await refuse("blocked", "blocked", "builder_blocked");
    if (!(await deps.takeChatCall(input.userId, input.turn.chatId, input.requestId))) {
      return await refuse("chat_full", "limit", "chat_cap");
    }
    if (!(await deps.takeDayCall(input.userId, input.requestId))) {
      return await refuse("limit", "rate_limited", "daily_count");
    }
  } catch (error) {
    logger.warn("builder ai chat could not check its limits", { error });
    return NO_CHAT_ANSWER("failed");
  }

  const values = readChatValues(input.turn.values);
  let provider;
  try {
    provider = deps.provider();
  } catch (error) {
    // A provider that cannot be made (a missing key): calm failure, the steps still work.
    logger.warn("builder ai chat could not start", { error });
    return NO_CHAT_ANSWER("failed");
  }
  const run = await runChatTurn({
    provider,
    turn: {
      history: input.turn.history,
      message: input.turn.message,
      touched: input.turn.touched,
    },
    values,
  });
  await writeUsage(deps, base, run);
  return run.done;
}

/**
 * What is sent to the database when a builder presses "Report a problem": the messages and the filled values, masked
 * here as well as in the database (the database's rule is the one that decides what is stored). Never logged.
 */
export function reportPayload(input: ReportProblemInput): {
  messages: { role: "builder" | "ai"; text: string }[];
  filled: Record<string, string | (string | number)[]>;
} {
  const filled: Record<string, string | (string | number)[]> = {};
  for (const [name, value] of Object.entries(input.filled)) {
    if (name === "contactPhone") continue;
    filled[name] =
      typeof value === "string"
        ? maskContacts(value)
        : value.map((one) => (typeof one === "string" ? maskContacts(one) : one));
  }
  return {
    messages: input.messages.map((one) => ({ role: one.role, text: maskContacts(one.text) })),
    filled,
  };
}

export { realFillDeps };

import "server-only";
import OpenAI, {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  APIUserAbortError,
} from "openai";
import type {
  ResponseCreateParamsStreaming,
  ResponseInputContent,
  ResponseInputItem,
  ResponseStreamEvent,
  Tool,
} from "openai/resources/responses/responses";
import { AI_PROVIDER_IDLE_TIMEOUT_MS, MAX_OUTPUT_TOKENS } from "@/config/ai";
import { logger } from "@/server/logger";
import { aiFailureFromHttpStatus, aiFailureFromThrown, describeAiFailure } from "./errors";
import type {
  AiCall,
  AiEvent,
  AiFailure,
  AiMessage,
  AiProvider,
  AiToolDefinition,
  AiUsage,
} from "./types";

/**
 * The OpenAI adapter (ADR-128 section 4.4), behind the neutral interface in `types.ts`. It speaks the
 * Responses API over the official `openai` package and turns each round into our own events, so nothing
 * above it knows OpenAI's field names, event names or error text.
 *
 * What it guarantees, rule by rule of section 4.4:
 * - Rule 2: tool arguments are parsed here (`undefined` when the text is not JSON); the loop validates them.
 * - Rule 3: one tool call per round is requested (`parallel_tool_calls: false`). If the model returns several
 *   anyway, every one is delivered, in order, never dropped. Parallel calls are switched on only after the
 *   conformance run against the real API passes the parallel cases (the owner's manual run).
 * - Rule 4: stateless. `store: false`, no stored responses and no conversation id; the whole conversation is
 *   sent on every call.
 * - Rule 5: no provider-hosted tools; only our function tools. (The web search is a call of its own,
 *   `web-search.ts`, never part of a chat round: ADR-218.)
 * - Rule 6: the model id and key are given by the caller (from `src/server/env.ts`); no model name is written here.
 * - Errors: every failure ends the stream with `stop: error` and one of our own failures; no provider message
 *   is kept, logged or passed on. The key is never copied into an event.
 */

/** OpenAI refuses `max_output_tokens` below this (API limit, checked against the Responses reference). */
const MINIMUM_OUTPUT_TOKENS = 16;

/** Error codes OpenAI gives for a request its safety layer declined before answering. */
const REFUSED_CODES: ReadonlySet<string> = new Set([
  "content_policy_violation",
  "content_filter",
  "invalid_prompt",
]);

export type OpenAiReasoningEffort =
  "none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max";

export interface OpenAiProviderOptions {
  readonly apiKey: string;
  /** The model id from configuration (`AI_MODEL`). */
  readonly model: string;
  /** The HTTP function. Tests pass a mock so no network is used; production uses the platform `fetch`. */
  readonly fetch?: typeof fetch;
  /** Only for tests and the data-residency host. Defaults to OpenAI's own address. */
  readonly baseURL?: string;
  /**
   * The reasoning level (`AI_REASONING_EFFORT`). Left out, no `reasoning` field is sent and the model's own
   * default applies. A level the model refuses ends the round as the usual provider failure.
   */
  readonly reasoningEffort?: OpenAiReasoningEffort;
  /** Overrides `AI_PROVIDER_IDLE_TIMEOUT_MS`. */
  readonly idleTimeoutMs?: number;
}

// ---------------------------------------------------------------- the request

function toolsForOpenAi(tools: readonly AiToolDefinition[]): Tool[] {
  return tools.map((tool): Tool => ({
    type: "function",
    name: tool.name,
    description: tool.description,
    parameters: { ...tool.parameters },
    // Strict mode wants the portable subset (every field required, no extra fields), which is what
    // `toPortableJsonSchema` produces.
    strict: true,
  }));
}

function inputForOpenAi(messages: readonly AiMessage[]): ResponseInputItem[] {
  const items: ResponseInputItem[] = [];
  for (const message of messages) {
    if (message.role === "user") {
      // A message with files carries the text and then each file as a part. Only a PDF is supported (`AiFile`);
      // the file goes inline as base64 (never stored: `store` is false), so there is no upload to clean up here.
      if (message.files === undefined || message.files.length === 0) {
        items.push({ role: "user", content: message.text });
      } else {
        items.push({
          role: "user",
          content: [
            { type: "input_text", text: message.text },
            ...message.files.map((file): ResponseInputContent => ({
              type: "input_file",
              filename: file.filename,
              file_data: `data:${file.mediaType};base64,${file.data}`,
            })),
          ],
        });
      }
    } else if (message.role === "assistant") {
      if (message.text !== "") items.push({ role: "assistant", content: message.text });
      for (const toolCall of message.toolCalls) {
        items.push({
          type: "function_call",
          call_id: toolCall.id,
          name: toolCall.name,
          arguments: JSON.stringify(toolCall.input),
        });
      }
    } else {
      items.push({
        type: "function_call_output",
        call_id: message.callId,
        output: message.content,
      });
    }
  }
  return items;
}

export function buildOpenAiRequest(
  call: AiCall,
  model: string,
  reasoningEffort?: OpenAiReasoningEffort,
): ResponseCreateParamsStreaming {
  const request: ResponseCreateParamsStreaming = {
    model,
    instructions: call.system,
    input: inputForOpenAi(call.messages),
    stream: true,
    store: false,
    max_output_tokens: Math.max(
      MINIMUM_OUTPUT_TOKENS,
      Math.min(call.maxOutputTokens, MAX_OUTPUT_TOKENS),
    ),
    ...(reasoningEffort === undefined ? {} : { reasoning: { effort: reasoningEffort } }),
  };
  // An answer-only round has no tools; the API is then sent neither a tool list nor a tool setting.
  if (call.tools.length === 0) return request;
  return {
    ...request,
    tools: toolsForOpenAi(call.tools),
    tool_choice: call.toolChoice ?? "auto",
    parallel_tool_calls: false,
  };
}

// ---------------------------------------------------------------- failures

/** The failure for an error code OpenAI puts in a stream event or a response, never for its message text. */
function failureFromCode(code: string | null | undefined): AiFailure {
  if (code === undefined || code === null) return describeAiFailure("rejected");
  if (REFUSED_CODES.has(code)) return describeAiFailure("refused");
  if (code === "rate_limit_exceeded") return describeAiFailure("rate_limited");
  // Our account has no credit left: retrying cannot help and the fault is ours, not the customer's.
  if (code === "insufficient_quota") return describeAiFailure("rejected");
  if (code === "server_error" || code === "overloaded" || code === "service_unavailable") {
    return describeAiFailure("unavailable");
  }
  return describeAiFailure("rejected");
}

interface FailureContext {
  /** Our own clock ran out, or the caller's signal fired. */
  readonly cancelled: boolean;
  /** At least one event had arrived, so the stream was cut rather than never started. */
  readonly started: boolean;
}

function failureFromThrown(error: unknown, context: FailureContext): AiFailure {
  if (context.cancelled) return describeAiFailure("timeout");
  if (error instanceof APIConnectionTimeoutError || error instanceof APIUserAbortError) {
    return describeAiFailure("timeout");
  }
  if (error instanceof APIConnectionError) {
    return describeAiFailure(context.started ? "interrupted" : "unavailable");
  }
  if (error instanceof APIError) {
    if (error.status === undefined) {
      // An error event inside the stream (no HTTP status of its own).
      return failureFromCode(error.code);
    }
    if (error.status === 400 && error.code !== null && error.code !== undefined) {
      if (REFUSED_CODES.has(error.code)) return describeAiFailure("refused");
    }
    if (error.status === 429 && error.code === "insufficient_quota") {
      return describeAiFailure("rejected");
    }
    return aiFailureFromHttpStatus(error.status);
  }
  // A body that stopped or sent text that is not valid event JSON, after the stream began.
  if (context.started) return describeAiFailure("interrupted");
  return aiFailureFromThrown(error);
}

// ---------------------------------------------------------------- the stream

interface PendingToolCall {
  readonly id: string;
  readonly name: string;
  readonly input: unknown;
}

interface RoundState {
  started: boolean;
  finished: boolean;
  refused: boolean;
  readonly toolCalls: PendingToolCall[];
}

/** The arguments as the model wrote them: an object when the text is JSON, `undefined` when it is not. */
function parseArguments(text: string): unknown {
  if (text.trim() === "") return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function usageEvent(usage: {
  input_tokens: number;
  output_tokens: number;
  input_tokens_details?: { cached_tokens?: number } | null;
}): AiEvent {
  const result: AiUsage = {
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    ...(typeof usage.input_tokens_details?.cached_tokens === "number"
      ? { cachedInputTokens: usage.input_tokens_details.cached_tokens }
      : {}),
  };
  return { type: "usage", ...result };
}

function errorStop(failure: AiFailure): AiEvent {
  return { type: "stop", reason: "error", failure };
}

/** Turns one provider event into zero or more of ours, and notes on `state` how the round is going. */
function translate(event: ResponseStreamEvent, state: RoundState): AiEvent[] {
  switch (event.type) {
    case "response.output_text.delta":
      return event.delta === "" ? [] : [{ type: "text_delta", text: event.delta }];

    case "response.refusal.delta":
      // The refusal text is the provider's own words; it never reaches the customer (the loop says it in fixed words).
      state.refused = true;
      return [];

    case "response.output_item.done":
      if (event.item.type === "function_call") {
        state.toolCalls.push({
          id: event.item.call_id,
          name: event.item.name,
          input: parseArguments(event.item.arguments),
        });
      }
      return [];

    case "response.completed": {
      state.finished = true;
      const events: AiEvent[] = state.toolCalls.map((toolCall): AiEvent => ({
        type: "tool_call",
        ...toolCall,
      }));
      if (event.response.usage) events.push(usageEvent(event.response.usage));
      if (state.toolCalls.length > 0) events.push({ type: "stop", reason: "tool_use" });
      else if (state.refused) events.push({ type: "stop", reason: "refusal" });
      else events.push({ type: "stop", reason: "end" });
      return events;
    }

    case "response.incomplete": {
      state.finished = true;
      const events: AiEvent[] = [];
      if (event.response.usage) events.push(usageEvent(event.response.usage));
      const reason = event.response.incomplete_details?.reason;
      if (reason === "max_output_tokens") events.push({ type: "stop", reason: "length" });
      else if (reason === "content_filter") events.push({ type: "stop", reason: "refusal" });
      else events.push(errorStop(describeAiFailure("interrupted")));
      return events;
    }

    case "response.failed":
      state.finished = true;
      return [errorStop(failureFromCode(event.response.error?.code))];

    case "error":
      state.finished = true;
      return [errorStop(failureFromCode(event.code))];

    default:
      return [];
  }
}

/**
 * Where a measured call's time went (`AiCall.timingLabel`): when OpenAI answered the request, when the first streamed
 * event came, how many events of each kind arrived and the last one, and how it ended. Logged once, with timings and
 * OpenAI's event names only, never text.
 */
function startTiming(label: string) {
  const startedAt = Date.now();
  let repliedMs: number | null = null;
  let firstEventMs: number | null = null;
  let lastEvent: string | null = null;
  const counts: Record<string, number> = {};
  let logged = false;
  return {
    replied() {
      repliedMs = Date.now() - startedAt;
    },
    event(type: string) {
      firstEventMs ??= Date.now() - startedAt;
      lastEvent = type;
      counts[type] = (counts[type] ?? 0) + 1;
    },
    end(outcome: "finished" | "cancelled" | "cut" | "error" | "left") {
      if (logged) return;
      logged = true;
      logger.info("ai provider call timing", {
        label,
        outcome,
        totalMs: Date.now() - startedAt,
        repliedMs,
        firstEventMs,
        lastEvent,
        events: counts,
      });
    },
  };
}

/**
 * The OpenAI provider. `stream` makes one request; it never throws for a provider failure, it ends with
 * `stop: error`. The caller's `signal` cancels the request, and so does silence longer than the idle timeout.
 */
export function createOpenAiProvider(options: OpenAiProviderOptions): AiProvider {
  const idleTimeoutMs = options.idleTimeoutMs ?? AI_PROVIDER_IDLE_TIMEOUT_MS;
  const client = new OpenAI({
    apiKey: options.apiKey,
    ...(options.baseURL === undefined ? {} : { baseURL: options.baseURL }),
    ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
    // The agent loop owns the one retry (section 4.5), and a hidden retry would double a customer's wait.
    maxRetries: 0,
    timeout: idleTimeoutMs,
  });

  return {
    name: "openai",
    async *stream(call) {
      if (call.signal?.aborted) {
        yield errorStop(describeAiFailure("timeout"));
        return;
      }

      const controller = new AbortController();
      const state: RoundState = { started: false, finished: false, refused: false, toolCalls: [] };
      let cancelled = false;
      let idleTimer: ReturnType<typeof setTimeout> | undefined;
      const cancel = () => {
        cancelled = true;
        controller.abort();
      };
      const restartIdleTimer = () => {
        clearTimeout(idleTimer);
        idleTimer = setTimeout(cancel, idleTimeoutMs);
      };
      call.signal?.addEventListener("abort", cancel, { once: true });

      const timing = call.timingLabel === undefined ? null : startTiming(call.timingLabel);
      try {
        restartIdleTimer();
        const events = await client.responses.create(
          buildOpenAiRequest(call, options.model, options.reasoningEffort),
          {
            signal: controller.signal,
          },
        );
        timing?.replied();
        for await (const event of events) {
          restartIdleTimer();
          state.started = true;
          timing?.event(event.type);
          for (const translated of translate(event, state)) yield translated;
          if (state.finished) {
            timing?.end("finished");
            return;
          }
        }
        // The body ended with no closing event: our clock or the caller's deadline stopped it, or it was cut off.
        timing?.end(cancelled ? "cancelled" : "cut");
        yield errorStop(describeAiFailure(cancelled ? "timeout" : "interrupted"));
      } catch (error) {
        timing?.end(cancelled ? "cancelled" : "error");
        yield errorStop(failureFromThrown(error, { cancelled, started: state.started }));
      } finally {
        timing?.end("left");
        clearTimeout(idleTimer);
        call.signal?.removeEventListener("abort", cancel);
        // Stops the request if the consumer left early or an error ended the round.
        controller.abort();
      }
    },
  };
}

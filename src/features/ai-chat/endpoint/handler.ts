import "server-only";
import type { AiProvider } from "@/server/ai";
import type { SessionView } from "@/server/auth/session";
import { logger, withLogContext } from "@/server/logger";
import { RateLimitedError } from "@/server/rate-limit/enforce";
import { AI_CHAT_RATE_LIMIT_SCOPES } from "@/server/rate-limit/limits";
import type { AiChatRateLimitScope } from "@/server/rate-limit/rate-limit";
import { readRequestId } from "@/server/request-id";
import type { AgentDone } from "../agent-types";
import { readMemoryAnswer, type MemoryAnswer } from "../buyer-memory/consent";
import { learnAfterTurn, type LearnReads } from "../buyer-memory/learn";
import { buyerNudgeOf, mayAskConsent, type BuyerMemory } from "../buyer-memory/needs";
import type { BuyerMemoryStore } from "../buyer-memory/store";
import {
  mayOfferEmails,
  readEmailsAnswer,
  type EmailsAnswerResult,
  type EmailsStanding,
} from "../match-emails/consent";
import type { MatchEmailsChatStore } from "../match-emails/store";
import type { ConfirmCard } from "../confirm/confirm-card";
import type { ChatContext } from "../context/page-context";
import { resolveContext } from "../context/resolve";
import { chatOwnerTag } from "../state/chat-owner";
import { readChatState } from "../state/chat-state";
import { createTurnMemory, type TurnMemory } from "../state/memory";
import { chatIdOf, noMatchOf, topicOf } from "./measures";
import { INPUT_MESSAGE_KEYS, type InputCheckResult } from "../guards/input";
import { buildSystemPrompt, promptVersionFor } from "../prompts/system-prompt";
import { aiVisitWindow } from "../tools/visit-window";
import type { ProposalOffer } from "../tools/proposal-offer";
import { encodeChatEvent, type ChatOutcome, type ChatStreamEvent } from "./events";
import { prepareConversation } from "./history";
import { parseChatRequest } from "./parse";
import {
  invalidRequestResponse,
  limitResponse,
  notFoundResponse,
  serverErrorResponse,
} from "./responses";
import { canShowMore, showMoreEvents, type ShowMoreState } from "./show-more";
import { NO_SUGGESTIONS, suggestionsMax } from "./suggestions";
import { runTurn, FALLBACK_HREF, type TurnSummary } from "./turn";
import type { ChatDeps, ChatUsageRecord } from "./types";

/**
 * `POST /api/ai/chat` (ADR-128 sections 4, 6 and 7; decision D-STREAM). The route file only calls this; the steps
 * run in this fixed order, the same as `defineAction` where they apply, and it writes no data:
 *
 *   1 flag (404 when off)   2 parse   3 session (optional)   4 input pre-check   5 limits
 *   6 agent loop   7 output check   8 stream   9 usage
 *
 * Steps 1 to 5 end in a plain JSON answer (404, 400/403/413/415, 401/429 with the screen to show, 500). From step 6 the
 * answer is a stream of events (`events.ts`). The message text is never logged, stored or put in an error; every log
 * line carries the request id (`withLogContext`, so the loop, the tools and the guards carry it too).
 *
 * With `FLAG_AI_BUYER_MEMORY` on (ADR-249), a signed-in customer's answer to the memory question is recorded after the
 * limits, from the button press, and what the message taught is kept after the last event, both in their own row only.
 * With `FLAG_AI_MATCH_EMAILS` on as well (ADR-250), a remembered buyer's press of the match email buttons is recorded the
 * same way, in their own row.
 */

const ROUTE = "ai-chat";

/**
 * The limits a message that the input check refused counts toward: the short limit only (ADR-128 section 7.1, "input
 * pre-check refusals count toward the burst limit only"). It made no model call, so it spends neither the free trial
 * nor the daily budget, and a refusal (or a check that failed on our side) never costs a customer a free message.
 */
const REFUSAL_LIMITS: readonly AiChatRateLimitScope[] = ["ai_chat_burst"];

/** Today's date for the prompt: the time now and the days a site visit may be prepared for (ADR-176). */
function todayFor(now: Date) {
  return { now, visit: aiVisitWindow(now) };
}
export async function handleAiChat(request: Request, deps: ChatDeps): Promise<Response> {
  const requestId = readRequestId(request.headers) ?? crypto.randomUUID();
  return withLogContext({ requestId, route: ROUTE }, () => handle(request, deps, requestId));
}

async function handle(request: Request, deps: ChatDeps, requestId: string): Promise<Response> {
  const started = Date.now();
  let session: SessionView | null = null;
  const visitor = visitorHashOf(deps, request);
  let chatId: string | null = null;
  const usage = (outcome: ChatOutcome, extra: Partial<ChatUsageRecord> = {}) =>
    saveUsage(deps, {
      requestId,
      at: new Date(started).toISOString(),
      caller: session === null ? "anonymous" : "signed_in",
      userId: session?.userId ?? null,
      // The two are never mixed (ADR-128 section 7.1): a signed-in caller has a user id and no visitor hash.
      visitorHash: session === null ? visitor : null,
      // The capacity rides on the prompt version (`2026-11-29.4-moderate`), so the admin can compare them.
      promptVersion: promptVersionFor(deps.capacity),
      outcome,
      limitedBy: null,
      inputTags: [],
      outputTags: [],
      outputCounts: {},
      numberUngrounded: 0,
      rounds: 0,
      retried: false,
      toolCallsPerRound: [],
      toolsRan: [],
      inputTokens: 0,
      outputTokens: 0,
      cachedInputTokens: 0,
      webSearches: 0,
      agentLimit: null,
      fallbackReason: null,
      durationMs: Date.now() - started,
      chatId,
      topic: null,
      noMatch: null,
      ...extra,
    });

  try {
    // 1 flag: the kill switch. Nothing else runs, so nothing about the endpoint is learned while it is off.
    if (!deps.isEnabled()) return notFoundResponse();

    // 2 parse
    const parsed = await parseChatRequest(request);
    if (!parsed.ok) {
      logger.info("ai chat request refused", { status: parsed.status });
      return invalidRequestResponse(parsed.status, requestId);
    }
    chatId = chatIdOf(parsed.request.chat);

    // 3 session: from the verified token only. If it cannot be read the message is refused (fail closed).
    session = await deps.getSession();

    // 4 input pre-check, on the new message and the earlier customer turns
    const { latest, history } = prepareConversation(parsed.request.messages);
    const inputTags = latest.tags;

    // 5 limits. A message the input check refused is answered with its fixed reply and counts toward fewer limits.
    const spend = async (scopes?: readonly AiChatRateLimitScope[]): Promise<Response | null> => {
      try {
        await deps.enforceLimits({
          session,
          requestId,
          ...(scopes === undefined ? {} : { scopes }),
        });
        return null;
      } catch (error) {
        const scope =
          error instanceof RateLimitedError
            ? AI_CHAT_RATE_LIMIT_SCOPES.find((known) => known === error.scope)
            : undefined;
        if (!(error instanceof RateLimitedError) || scope === undefined) throw error;
        logger.info("ai chat limited", { scope });
        await usage("rate_limited", { limitedBy: scope, inputTags });
        return limitResponse(scope, error.retryAfter, requestId, deps.translate);
      }
    };
    if (latest.action === "refuse") {
      const limited = await spend(REFUSAL_LIMITS);
      if (limited !== null) return limited;
      return streamResponse(requestId, deps, () =>
        refusalEvents(deps, requestId, latest.messageKey, usage, inputTags),
      );
    }

    // The requirements state (ADR-206): checked by its signature; one that does not verify is no state at all. It must
    // have been made for this account or for a guest (AI-BUG-003): another account's state is no state either.
    const owner = chatOwnerTag(session?.userId ?? null);
    const state = readChatState(parsed.request.state, new Date(), owner);
    // The Show more button with a remembered search: the next page with no model call, so it counts toward the short
    // limit only, like a refusal (it spends neither a free message nor the daily budget).
    if (parsed.request.more === true && canShowMore(state, deps.tools)) {
      const limited = await spend(REFUSAL_LIMITS);
      if (limited !== null) return limited;
      const signedIn = session !== null;
      return streamResponse(requestId, deps, () =>
        moreEvents(deps, requestId, state, { signedIn, owner }, usage, inputTags),
      );
    }

    // A server that is not set up must not spend a visitor's free message, so the provider is made before the limits.
    const provider = deps.createProvider();
    const limited = await spend();
    if (limited !== null) return limited;

    // The buyer memory (ADR-249): a signed-in customer's own row, after their button press when this message is one.
    const buyer = session === null ? null : await readBuyerMemory(deps, parsed.request.memory);
    // The match emails (ADR-250): for a remembered buyer, after their press of one of the two buttons.
    const emails = await readMatchEmails(deps, buyer, parsed.request.emails);

    // 6 to 9: the agent loop, the output check, the stream, usage
    const pageContext = await readPageContext(deps, parsed.request.context, session !== null);
    const city = await readChosenCity(deps);
    // The web search (ADR-218): for a signed-in customer only, when the server has it (FLAG_AI_WEB_SEARCH).
    const webTool = session === null ? undefined : deps.webSearch?.tool;
    const webSearch = webTool !== undefined;
    // The three memory tools only for a customer who agreed (ADR-249).
    const agreed = (buyer?.memory?.consentedAt ?? null) !== null;
    const memoryTools = agreed ? (deps.buyerMemory?.tools ?? []) : [];
    const tools = [...deps.tools, ...(webTool === undefined ? [] : [webTool]), ...memoryTools];
    const system = buildSystemPrompt({
      translate: deps.translate,
      addInjectionReminder: latest.addReminder,
      ...(deps.placeSearch === true ? { placeSearch: true } : {}),
      ...(session === null ? { guest: true } : {}),
      ...(webSearch ? { webSearch: true } : {}),
      ...(pageContext === null ? {} : { pageContext }),
      ...(city === null ? {} : { city }),
      requirements: state,
      today: todayFor(new Date()),
      ...(deps.capacity === undefined ? {} : { capacity: deps.capacity }),
      ...(buyer === null
        ? {}
        : {
            buyerMemory: {
              memory: buyer.memory,
              ...(buyer.answered === null ? {} : { answered: buyer.answered }),
              newVisit: history.length === 0,
              translate: deps.translate,
              ...(emails === null
                ? {}
                : {
                    emails: {
                      on: emails.standing.on,
                      ...(emails.answered === null ? {} : { answered: emails.answered }),
                    },
                  }),
            },
          }),
    });
    const memory = createTurnMemory(state);
    const conversation = [...history, { role: "user" as const, text: latest.text }];
    return streamResponse(requestId, deps, (stop) =>
      answerEvents({
        deps,
        requestId,
        request,
        started,
        provider,
        tools,
        system,
        conversation,
        latest,
        usage,
        stop,
        session,
        memory,
        owner,
        chosenCity: city?.name,
        shown: shownKeys(pageContext),
        buyer,
        emails,
      }),
    );
  } catch (error) {
    logger.error("ai chat failed", { error });
    try {
      await deps.reportError?.(error, { source: "handler", requestId, route: ROUTE });
    } catch {
      // Reporting an error must never become a second error.
    }
    await usage("error");
    return serverErrorResponse(requestId, deps.translate);
  }
}

// ---------------------------------------------------------------- the chosen city

/** The city the customer chose in the header and the other listed cities; null when it cannot be read (never an error). */
async function readChosenCity(
  deps: ChatDeps,
): Promise<{ readonly name: string; readonly others: readonly string[] } | null> {
  if (deps.chosenCity === undefined) return null;
  try {
    return await deps.chosenCity();
  } catch (error) {
    logger.warn("ai chat chosen city could not be read", { error });
    return null;
  }
}

// ---------------------------------------------------------------- page context

/**
 * The homes and projects the checked page context names (ADR-180), as `home:ID` and `project:SLUG`: the page the chat
 * was opened from, the homes it compares, and the last answer's cards. `save_listing` may act on these (ADR-228).
 */
export function shownKeys(context: ChatContext | null): string[] {
  if (context === null) return [];
  const homes = [
    ...(context.home === undefined ? [] : [context.home]),
    ...(context.compare ?? []),
    ...(context.shownHomes ?? []),
  ];
  const projects = [
    ...(context.project === undefined ? [] : [context.project]),
    ...(context.shownProjects ?? []),
  ];
  return [...homes.map((id) => `home:${id}`), ...projects.map((slug) => `project:${slug}`)];
}

/** The checked page context of the request (AI-P7-T01), or null; a failing read is logged and means no context. */
async function readPageContext(
  deps: ChatDeps,
  raw: unknown,
  signedIn: boolean,
): Promise<ChatContext | null> {
  if (deps.contextReads === undefined || raw === undefined) return null;
  try {
    // A guest's project page gives the assistant no project (login wall, ADR-171).
    return await resolveContext(raw, deps.contextReads, { projects: signedIn });
  } catch (error) {
    logger.error("ai chat page context could not be read", { error });
    return null;
  }
}

// ---------------------------------------------------------------- usage

/** The visitor hash for the usage row; any failure gives null, because it must never change the answer. */
function visitorHashOf(deps: ChatDeps, request: Request): string | null {
  try {
    return deps.visitorHash?.(request.headers) ?? null;
  } catch (error) {
    logger.error("ai chat visitor hash failed", { error });
    return null;
  }
}

async function saveUsage(deps: ChatDeps, record: ChatUsageRecord): Promise<void> {
  try {
    await deps.recordUsage(record);
  } catch (error) {
    // The usage step never changes what the customer gets.
    logger.error("ai chat usage could not be recorded", { error });
  }
}

/** Hands the finishing work to the platform so it survives a cancelled response; never throws. */
function keepAlive(deps: ChatDeps, work: Promise<unknown>): void {
  try {
    deps.keepAlive?.(work);
  } catch (error) {
    logger.error("ai chat could not keep the function alive", { error });
  }
}

type UsageWriter = (outcome: ChatOutcome, extra?: Partial<ChatUsageRecord>) => Promise<void>;

// ---------------------------------------------------------------- the streams

/** A fixed reply from the input check: no model call, one `text` event. */
async function* refusalEvents(
  deps: ChatDeps,
  requestId: string,
  messageKey: string,
  usage: UsageWriter,
  inputTags: ChatUsageRecord["inputTags"],
): AsyncGenerator<ChatStreamEvent> {
  let outcome: ChatOutcome = "error";
  try {
    yield { type: "start", requestId };
    if (messageKey === INPUT_MESSAGE_KEYS.failedClosed) {
      yield {
        type: "replace",
        key: messageKey,
        text: deps.translate(messageKey),
        href: FALLBACK_HREF,
      };
    } else {
      yield { type: "text", text: deps.translate(messageKey) };
    }
    outcome = "refused";
    yield { type: "done", outcome };
  } finally {
    await usage(outcome, { inputTags });
  }
}

/** The next page of the remembered search, from the Show more button: no model call, one fixed line and the cards. */
async function* moreEvents(
  deps: ChatDeps,
  requestId: string,
  state: ShowMoreState,
  viewer: { readonly signedIn: boolean; readonly owner: string },
  usage: UsageWriter,
  inputTags: ChatUsageRecord["inputTags"],
): AsyncGenerator<ChatStreamEvent> {
  let outcome: ChatOutcome = "error";
  let toolsRan: readonly string[] = [];
  try {
    yield { type: "start", requestId };
    const more = showMoreEvents({
      tools: deps.tools,
      translate: deps.translate,
      signedIn: viewer.signedIn,
      owner: viewer.owner,
      state,
    });
    while (true) {
      const next = await more.next();
      if (next.done) {
        outcome = next.value.outcome;
        toolsRan = next.value.toolsRan;
        break;
      }
      yield next.value;
    }
    yield { type: "done", outcome };
  } finally {
    await usage(outcome, { inputTags, toolsRan });
  }
}

interface AnswerInput {
  readonly deps: ChatDeps;
  readonly requestId: string;
  readonly request: Request;
  /** When the request arrived: the time limit and the hard stop count from here, not from when the stream is built. */
  readonly started: number;
  readonly provider: AiProvider;
  /** The tools of this message: the fixed list, with the web search when it is on for this customer (ADR-218). */
  readonly tools: ChatDeps["tools"];
  readonly system: string;
  readonly conversation: Parameters<typeof runTurn>[0]["messages"];
  readonly latest: Exclude<InputCheckResult, { action: "refuse" }>;
  readonly usage: UsageWriter;
  readonly stop: AbortController;
  /** The caller of this request, from the verified token (null for a visitor): who a confirm card is built for. */
  readonly session: SessionView | null;
  /** The requirements state of this message (ADR-206). */
  readonly memory: TurnMemory;
  /** The caller's owner tag (AI-BUG-003): the next state is signed for it. */
  readonly owner: string;
  /** The city the customer chose in the site's header, when it is known. */
  readonly chosenCity: string | undefined;
  /** The homes and projects the page context names as shown (ADR-228). */
  readonly shown: readonly string[];
  /** The buyer memory of this message (ADR-249), or null (a guest, the flag off, a read that failed). */
  readonly buyer: BuyerMemoryTurn | null;
  /** The match emails of this message (ADR-250), or null (not remembered, the switches off, a read that failed). */
  readonly emails: MatchEmailsTurn | null;
}

/** The confirm card for an offer; a failure gives no card (the answer stands alone) and never an error. */
async function safeConfirmCard(
  deps: ChatDeps,
  offer: ProposalOffer,
  session: SessionView | null,
): Promise<ConfirmCard | null> {
  try {
    return (await deps.confirmCard?.(offer, session)) ?? null;
  } catch (error) {
    logger.error("ai chat confirm card failed", { error });
    return null;
  }
}

async function* answerEvents(input: AnswerInput): AsyncGenerator<ChatStreamEvent> {
  const { deps, latest } = input;
  const { timing } = deps;
  const remaining = (limitMs: number) => Math.max(1, limitMs - (Date.now() - input.started));
  const customerLeft = () => input.request.signal.aborted || input.stop.signal.aborted;
  const signal = AbortSignal.any([
    input.stop.signal,
    input.request.signal,
    AbortSignal.timeout(remaining(timing.hardStopMs)),
  ]);
  const timeLimit = AbortSignal.timeout(remaining(timing.timeLimitMs));

  let summary: TurnSummary | null = null;
  let outcome: ChatOutcome = "error";
  try {
    yield { type: "start", requestId: input.requestId };
    if (latest.action === "mask") {
      yield {
        type: "notice",
        key: latest.noticeKey,
        text: deps.translate(latest.noticeKey),
      };
    }
    const turn = runTurn({
      provider: input.provider,
      tools: input.tools,
      translate: deps.translate,
      system: input.system,
      messages: input.conversation,
      customerMessage: latest.text,
      signedIn: input.session !== null,
      memory: input.memory,
      owner: input.owner,
      ...(deps.capacity === undefined ? {} : { capacity: deps.capacity }),
      ...(deps.suggestReplies === undefined
        ? {}
        : {
            suggest: (asked: {
              customerMessage: string;
              answer: string;
              listed: string | null;
              signal: AbortSignal;
            }) =>
              deps.suggestReplies?.(input.provider, {
                ...asked,
                most: suggestionsMax(deps.capacity),
              }) ?? Promise.resolve(NO_SUGGESTIONS),
          }),
      ...(input.chosenCity === undefined ? {} : { chosenCity: input.chosenCity }),
      shown: input.shown,
      ...(input.buyer === null
        ? {}
        : { buyerMemory: { ask: input.buyer.ask, nudge: buyerNudgeOf(input.buyer.memory) } }),
      ...(input.emails === null
        ? {}
        : {
            matchEmails: {
              offer: input.emails.offer,
              hasEmail: () => input.emails?.store.hasVerifiedEmail() ?? Promise.resolve(false),
              // Shown before, in any chat: never again, with no call. Otherwise the database says whether this is the once.
              claimNoEmailLine: () =>
                input.emails === null || input.emails.standing.noEmailShown
                  ? Promise.resolve(false)
                  : input.emails.store.claimNoEmailLine(),
            },
          }),
      signal,
      timeLimit,
      ...(deps.confirmCard === undefined
        ? {}
        : {
            confirmCard: (offer: ProposalOffer) => safeConfirmCard(deps, offer, input.session),
          }),
    });
    while (true) {
      const next = await turn.next();
      if (next.done) {
        summary = next.value;
        break;
      }
      yield next.value;
    }
    outcome = summary.outcome;
    // The hard stop (not the customer leaving) ended the turn: the customer gets the fixed fallback, not silence.
    if (outcome === "aborted" && !customerLeft()) {
      outcome = "fallback";
      yield {
        type: "replace",
        key: INPUT_MESSAGE_KEYS.failedClosed,
        text: deps.translate(INPUT_MESSAGE_KEYS.failedClosed),
        href: FALLBACK_HREF,
      };
    }
    yield { type: "done", outcome };
  } finally {
    const agent = summary?.agent ?? null;
    // Names and numbers only: the outcome, never what was said.
    logger.info("ai chat finished", { outcome, rounds: agent?.rounds ?? 0 });
    await input.usage(outcome, {
      inputTags: latest.tags,
      outputTags: summary?.output?.tags ?? [],
      outputCounts: summary?.output?.counts ?? {},
      numberUngrounded: summary?.output?.shadow.numberUngrounded ?? 0,
      rounds: agent?.rounds ?? 0,
      retried: agent?.retried ?? false,
      toolCallsPerRound: agent?.toolCallsPerRound ?? [],
      toolsRan: agent?.toolsRan ?? [],
      // The suggestion call's tokens count with the agent's: one row per message.
      inputTokens: (agent?.usage.inputTokens ?? 0) + (summary?.extraUsage?.inputTokens ?? 0),
      outputTokens: (agent?.usage.outputTokens ?? 0) + (summary?.extraUsage?.outputTokens ?? 0),
      cachedInputTokens:
        (agent?.usage.cachedInputTokens ?? 0) + (summary?.extraUsage?.cachedInputTokens ?? 0),
      webSearches: agent?.usage.webSearches ?? 0,
      agentLimit: agent?.limit ?? null,
      fallbackReason: agent?.fallbackReason ?? null,
      topic: agent === null ? null : topicOf(agent.toolsRan),
      noMatch: noMatchOf(input.memory.noMatch()),
    });
    await saveInterest(deps, input.session, agent, input.requestId, input.memory.aboutBefore());
    await saveBuyerMemory(input.buyer, agent, input.memory);
  }
}

// ---------------------------------------------------------------- the buyer memory

/** The buyer memory of one message (ADR-249): the store, the row, the button pressed and whether to ask. */
interface BuyerMemoryTurn {
  readonly store: BuyerMemoryStore;
  readonly memory: BuyerMemory | null;
  readonly answered: MemoryAnswer | null;
  /** The question may be shown on this message: no answer yet, or a no older than 90 days, and no press just now. */
  readonly ask: boolean;
  readonly reads: LearnReads;
}

/**
 * The customer's own row, with the flag on (the dependency is present). A press of "Yes, remember" or "No, thanks"
 * (`memory` in the request) is recorded first, from the press itself. A failure is logged and gives no memory: nothing
 * is asked, read or kept for this message, and the answer is as before.
 */
async function readBuyerMemory(deps: ChatDeps, pressed: unknown): Promise<BuyerMemoryTurn | null> {
  const memoryDeps = deps.buyerMemory;
  if (memoryDeps === undefined) return null;
  const answered = readMemoryAnswer(pressed);
  try {
    const store = await memoryDeps.store();
    if (answered !== null) {
      await store.answer(answered === "yes");
      // A yes or a no only, never a need.
      logger.info("ai buyer memory answered", { remember: answered === "yes" });
    }
    const memory = await store.read();
    return {
      store,
      memory,
      answered,
      ask: answered === null && mayAskConsent(memory),
      reads: memoryDeps.reads,
    };
  } catch (error) {
    logger.error("ai buyer memory could not be read", { error });
    return null;
  }
}

// ---------------------------------------------------------------- the match emails

/** The match emails of one message (ADR-250): the store, where the buyer stands, the press and whether to offer. */
interface MatchEmailsTurn {
  readonly store: MatchEmailsChatStore;
  readonly standing: EmailsStanding;
  /** What the database did with a press on this message, or null when there was none. */
  readonly answered: EmailsAnswerResult | null;
  /** The offer may be made on this message (the turn still waits for a search answer, once per chat). */
  readonly offer: boolean;
}

/**
 * For a remembered buyer with the switches on (the dependency is present): a press of "Yes, email me" or "No, thanks"
 * (`emails` in the request) is recorded first, from the press itself, through the database function that checks the
 * memory consent and the verified email. A failure is logged and gives nothing: no offer, no press recorded, the answer
 * as before.
 */
async function readMatchEmails(
  deps: ChatDeps,
  buyer: BuyerMemoryTurn | null,
  pressed: unknown,
): Promise<MatchEmailsTurn | null> {
  const memory = buyer?.memory ?? null;
  if (deps.matchEmails === undefined || memory === null || memory.consentedAt === null) return null;
  const press = readEmailsAnswer(pressed);
  try {
    const store = await deps.matchEmails.store();
    let standing: EmailsStanding = {
      remembered: true,
      on: memory.emails?.on ?? false,
      declinedAt: memory.emails?.declinedAt ?? null,
      noEmailShown: memory.emails?.noEmailShown ?? false,
    };
    let answered: EmailsAnswerResult | null = null;
    if (press !== null) {
      answered = await store.answer(press === "yes");
      // What the database did, never the address.
      logger.info("ai match emails answered", { result: answered });
      if (answered === "on") standing = { ...standing, on: true, declinedAt: null };
      if (answered === "off")
        standing = { ...standing, on: false, declinedAt: new Date().toISOString() };
    }
    return { store, standing, answered, offer: mayOfferEmails(standing, press) };
  } catch (error) {
    logger.error("ai match emails could not be read", { error });
    return null;
  }
}

/** What the message taught, after the last event, for a customer who agreed; it never changes the answer. */
async function saveBuyerMemory(
  buyer: BuyerMemoryTurn | null,
  agent: AgentDone | null,
  memory: TurnMemory,
): Promise<void> {
  if (buyer === null || agent === null) return;
  if (agent.outcome !== "answered" && agent.outcome !== "limit") return;
  await learnAfterTurn({
    store: buyer.store,
    memory: buyer.memory,
    search: memory.current(),
    agent,
    reads: buyer.reads,
  });
}

/**
 * Buyer interest points (ADR-226): only with the setting on (the dependency is present), only for a signed-in customer
 * and only after an answer. It runs after the last event, so nothing the customer sees waits for it, and a failure
 * never changes the answer.
 */
async function saveInterest(
  deps: ChatDeps,
  session: SessionView | null,
  agent: AgentDone | null,
  requestId: string,
  aboutBefore: string | null,
): Promise<void> {
  if (deps.recordInterest === undefined || session === null || agent === null) return;
  if (agent.outcome !== "answered" && agent.outcome !== "limit") return;
  try {
    await deps.recordInterest(session.userId, agent, requestId, aboutBefore);
  } catch (error) {
    logger.error("ai chat buyer interest could not be recorded", { error });
  }
}

/**
 * The response: events are written as they are produced, one line each. If the customer leaves (the stream is
 * cancelled) the loop is stopped. An unexpected failure after the stream began ends it with the fixed fallback.
 */
function streamResponse(
  requestId: string,
  deps: ChatDeps,
  events: (stop: AbortController) => AsyncGenerator<ChatStreamEvent>,
): Response {
  const stop = new AbortController();
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: ChatStreamEvent) => {
        if (!cancelled) controller.enqueue(encodeChatEvent(event));
      };
      const work = (async () => {
        try {
          for await (const event of events(stop)) send(event);
        } catch (error) {
          logger.error("ai chat stream failed", { error });
          send({
            type: "replace",
            key: INPUT_MESSAGE_KEYS.failedClosed,
            text: deps.translate(INPUT_MESSAGE_KEYS.failedClosed),
            href: FALLBACK_HREF,
          });
          send({ type: "done", outcome: "error" });
        } finally {
          if (!cancelled) controller.close();
        }
      })();
      // A customer who leaves ends the response, but the loop still has to finish and its usage be written (the
      // tokens were spent): on serverless the function is only kept alive for work that was handed to `after`.
      work.catch((error: unknown) => logger.error("ai chat stream ended badly", { error }));
      keepAlive(deps, work);
    },
    cancel() {
      cancelled = true;
      stop.abort();
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Content-Type-Options": "nosniff",
      "x-request-id": requestId,
    },
  });
}

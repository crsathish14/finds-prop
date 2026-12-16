import "server-only";
import type { AiCapacityMode } from "@/config/ai";
import type { Translate } from "@/lib/format";
import type { AiMessage, AiProvider, AiUsage } from "@/server/ai";
import { logger } from "@/server/logger";
import { runAgent } from "../agent";
import { listedText } from "../listed-stock";
import { getZones } from "../zones";
import type { AgentDone } from "../agent-types";
import {
  createOutputGuard,
  OUTPUT_MESSAGE_KEYS,
  type OutputEvent,
  type OutputSummary,
} from "../guards/output";
import { SYSTEM_PROMPT_CANARY } from "../prompts/version";
import type { ConfirmCard } from "../confirm/confirm-card";
import { SITE_LINKS } from "../site-links";
import { sourceHref } from "../source-links";
import { askedForLink } from "./link-request";
import type { ProposalOffer } from "../tools/proposal-offer";
import { aboutAfter } from "../interest-points";
import { consentReplies, MEMORY_MESSAGE_KEYS } from "../buyer-memory/consent";
import { emailsReplies, MATCH_EMAIL_MESSAGE_KEYS, type EmailsOffer } from "../match-emails/consent";
import type { BuyerNudge } from "../buyer-memory/needs";
import { signChatState } from "../state/chat-state";
import type { TurnMemory } from "../state/memory";
import { offerKey, offeredByReplies } from "../state/offers";
import { seeAllLink } from "../state/see-all";
import { pickReplies, withSuggestions } from "./replies";
import { checkSuggestions, suggestionsMax, type SuggestedReplies } from "./suggestions";
import type { AnyAiChatTool, CardReference } from "../tools/types";
import type { ChatOutcome, ChatStreamEvent } from "./events";

/**
 * One customer message, from the agent loop to the events the customer receives (ADR-128 section 4.5 and 6.4.2).
 *
 * The loop gives the model's answer only once its last round is read (text from a round that ends with a tool call is
 * never passed on), so the answer arrives together with, and just before, the loop's `done` event. This holds the
 * pieces until `done` and then gives the output check what it needs and has not had before: the text of this turn's
 * tool results and the records they named (`toolResults`, `references`), the canary and the prompt text. Each
 * sentence is checked before it is sent; a failed check sends one `replace` and nothing after it. A check that
 * throws fails closed with the same fixed fallback, never the unchecked text.
 */

/** The search page the fixed fallback offers, built by code (ADR-128 section 4.5). */
export const FALLBACK_HREF = "/resale-and-rent";

export interface TurnInput {
  readonly provider: AiProvider;
  readonly tools: readonly AnyAiChatTool[];
  readonly translate: Translate;
  /** The system prompt for this message, given to the loop and to the output check. */
  readonly system: string;
  /** The conversation, ending with the customer's new message (masked as the input check left it). */
  readonly messages: readonly AiMessage[];
  /** The customer's new message as the model sees it: figures the customer wrote may be said back. */
  readonly customerMessage: string;
  /** Whether the customer is signed in: the tools that list homes and projects refuse otherwise (ADR-171). */
  readonly signedIn: boolean;
  /** The hard stop (the customer left or the function is about to be cut off). */
  readonly signal: AbortSignal;
  /** The time limit for the whole message. */
  readonly timeLimit: AbortSignal;
  /**
   * Builds the confirm card for what a propose tool offered (AI-P6-T02). Absent means no card is ever sent. It must
   * not throw; a null answer means no card.
   */
  readonly confirmCard?: (offer: ProposalOffer) => Promise<ConfirmCard | null>;
  /**
   * The requirements state of this message (ADR-206): the search tools read and record their pages through it, and the
   * answer hands the next state on in a `state` event. Absent means no state (the tests of the older parts).
   */
  readonly memory?: TurnMemory;
  /** The customer's owner tag (AI-BUG-003): the next state is signed for it, so no other account can use it. Absent means a guest. */
  readonly owner?: string;
  /** The city the customer chose in the site's header; the searches with no city of their own look there. */
  readonly chosenCity?: string;
  /**
   * The AI's suggested reply buttons (owner, 29 Nov 2026), asked for after the checked answer; left out, only the fixed
   * buttons show. It never throws.
   */
  readonly suggest?: (input: {
    readonly customerMessage: string;
    readonly answer: string;
    /** What this message's searches found listed (`listedText`), or null when no search ran (ADR-175 amendment). */
    readonly listed: string | null;
    readonly signal: AbortSignal;
  }) => Promise<SuggestedReplies>;
  /**
   * How much is left to the model (owner, 29 Nov 2026). `moderate`: the cards are the ones the answer points to (all
   * of them when it points to none), and every button is the AI's. Absent means `weak`.
   */
  readonly capacity?: AiCapacityMode;
  /**
   * The homes (`home:ID`) and projects (`project:SLUG`) the page context names as shown (ADR-180): the page the chat was
   * opened from and the last answer's cards, checked against what is listed now. With the searches this message
   * remembers, they are what `save_listing` may act on (ADR-228).
   */
  readonly shown?: readonly string[];
  /**
   * The buyer memory (ADR-249), only while `FLAG_AI_BUYER_MEMORY` is on and the customer is signed in. `ask`: the
   * customer may be asked whether to be remembered (no answer yet, or a no older than 90 days); the question shows after
   * the first answer of this chat that ran a search, once per chat. `nudge`: what the searches' order uses, for a
   * customer who agreed. Absent: nothing is asked and the searches are as before.
   */
  readonly buyerMemory?: { readonly ask: boolean; readonly nudge: BuyerNudge | null };
  /**
   * The daily match emails (ADR-250), only with the switches on, for a remembered buyer whose emails are off and who did
   * not say no in the last 90 days. `offer`: they may be offered on this message; after the first answer of this chat
   * that ran a search, once per chat, `hasEmail` decides between the offer with its buttons and the line about adding an
   * email. The line shows once ever per customer: `claimNoEmailLine` says whether this is that once (owner, 14 Dec
   * 2026). Absent: nothing is offered.
   */
  readonly matchEmails?: {
    readonly offer: boolean;
    readonly hasEmail: () => Promise<boolean>;
    readonly claimNoEmailLine: () => Promise<boolean>;
  };
}

/** What the usage step needs after the turn. `agent` is null only if the loop ended without its `done` event. */
export interface TurnSummary {
  readonly outcome: Exclude<ChatOutcome, "rate_limited">;
  readonly agent: AgentDone | null;
  readonly output: OutputSummary | null;
  /** The tokens of the suggestion call, counted in the message's usage row with the agent's. */
  readonly extraUsage?: AiUsage | null;
}

/** The write tool whose success tells the page to read its hearts again. */
const SAVE_LISTING_TOOL = "save_listing";
/** The memory tool whose success shows the fixed "I've forgotten" line (ADR-249). */
const FORGET_TOOL = "forget_me";

/**
 * Whether a home or project was shown in this chat (ADR-228): named by the page context, or a search page, an offer
 * or a result this chat remembers. The agent adds the results of this message's earlier rounds.
 */
export function shownCheck(input: Pick<TurnInput, "shown" | "memory">): (key: string) => boolean {
  const named = new Set(input.shown ?? []);
  const { memory } = input;
  return (key) => {
    if (named.has(key)) return true;
    if (memory === undefined) return false;
    if (memory.wasOffered(key)) return true;
    if (key.startsWith("home:")) return memory.seenBefore("search_properties", key.slice(5));
    if (key.startsWith("project:")) return memory.seenBefore("search_projects", key.slice(8));
    return false;
  };
}

/**
 * Whether the account has a verified email decides what is shown: the offer, or the line about adding an email, which
 * shows once ever. A line shown before, or a failed read, shows nothing (null).
 */
async function emailsOfferFor(
  emails: NonNullable<TurnInput["matchEmails"]>,
): Promise<EmailsOffer | null> {
  try {
    if (await emails.hasEmail()) return "ask";
    return (await emails.claimNoEmailLine()) ? "no_email" : null;
  } catch {
    logger.error("ai match emails: the email state could not be read");
    return null;
  }
}

function fallbackReplace(translate: Translate): ChatStreamEvent {
  return {
    type: "replace",
    key: OUTPUT_MESSAGE_KEYS.fallback,
    text: translate(OUTPUT_MESSAGE_KEYS.fallback),
    href: FALLBACK_HREF,
  };
}

function toStreamEvent(event: OutputEvent, translate: Translate): ChatStreamEvent {
  switch (event.type) {
    case "text":
      return { type: "text", text: event.text };
    case "card":
      return { type: "card", reference: event.reference };
    case "source":
      return {
        type: "source",
        kind: event.reference.kind,
        title: event.reference.title,
        // A reference reaches here only with an address (the guard checks), so the empty text is never drawn.
        href: sourceHref(event.reference) ?? "",
      };
    case "link":
      return {
        type: "link",
        key: event.key,
        text: translate(SITE_LINKS[event.key].labelKey),
        href: SITE_LINKS[event.key].path,
      };
    case "notice":
      return { type: "notice", key: event.messageKey, text: translate(event.messageKey) };
    case "replace":
      return {
        type: "replace",
        key: event.messageKey,
        text: translate(event.messageKey),
        // The fallback offers the search page; the self-description does not.
        ...(event.messageKey === OUTPUT_MESSAGE_KEYS.fallback ? { href: FALLBACK_HREF } : {}),
      };
  }
}

/** The EMI lookup: an answer that used it is about money, not about a listing, so it gets no automatic card. */
const EMI_TOOL_NAME = "calculate_emi";

/**
 * Whether the records the tools returned this turn get a card without a marker. Not when the turn ended with a
 * proposal (the customer sees the confirm card, not a listing card), not when the EMI lookup ran (an EMI answer), and
 * not when no tool returned a record (a refusal, an off-topic decline or an empty search made no lookup, so there is
 * nothing to show). The marker still works in every one of those cases.
 */
export function showsAutomaticCards(agent: AgentDone): boolean {
  return (
    agent.references.some(
      (reference) => reference.kind === "home" || reference.kind === "project",
    ) &&
    agent.offers.length === 0 &&
    !agent.toolsRan.includes(EMI_TOOL_NAME)
  );
}

/**
 * Whether the articles and questions the content tools returned this turn get a source link under the answer (ADR-143
 * section 6.5). Not when the turn ended with a proposal: the customer sees the confirm card, not a source.
 */
export function showsAutomaticSources(agent: AgentDone): boolean {
  return (
    agent.offers.length === 0 &&
    agent.references.some(
      (reference) =>
        reference.kind === "article" || reference.kind === "faq" || reference.kind === "job",
    )
  );
}

/** A card marker in the model's text: `[[home:` or `[[project:`. */
const CARD_MARKER = /\[\[(?:home|project):/u;

/**
 * Whether every record the tools returned gets a card, beside the ones the answer points to. With a moderate model
 * (owner, 29 Nov 2026) the answer picks its cards: when it points to at least one, only those are drawn; when it points
 * to none, every record still gets one, so a list never shows without its cards.
 */
export function drawsEveryCard(agent: AgentDone, capacity: AiCapacityMode, text: string): boolean {
  if (!showsAutomaticCards(agent)) return false;
  return !(capacity === "moderate" && CARD_MARKER.test(text));
}

export async function* runTurn(input: TurnInput): AsyncGenerator<ChatStreamEvent, TurnSummary> {
  const { translate } = input;
  const capacity = input.capacity ?? "weak";
  const deltas: string[] = [];
  let agent: AgentDone | null = null;
  const nudge = input.buyerMemory?.nudge ?? null;

  for await (const event of runAgent({
    provider: input.provider,
    tools: input.tools,
    system: input.system,
    messages: input.messages,
    context: {
      translate,
      locale: "en",
      signedIn: input.signedIn,
      ...(input.memory === undefined ? {} : { search: input.memory }),
      ...(input.chosenCity === undefined ? {} : { chosenCity: input.chosenCity }),
      shown: shownCheck(input),
      ...(nudge === null ? {} : { buyer: nudge }),
    },
    signal: input.signal,
    timeLimit: input.timeLimit,
  })) {
    if (event.type === "status") yield { type: "status", text: translate(event.messageKey) };
    else if (event.type === "text_delta") deltas.push(event.text);
    else agent = event;
  }

  if (agent === null) {
    logger.error("ai agent ended without a result");
    yield fallbackReplace(translate);
    return { outcome: "fallback", agent, output: null };
  }
  // The chat saved or removed a home or project in words (ADR-228): the page reads its hearts again, whatever the answer.
  if (agent.toolUses.some((use) => use.tool === SAVE_LISTING_TOOL)) yield { type: "saved" };
  if (agent.outcome === "aborted") return { outcome: "aborted", agent, output: null };
  if (agent.outcome === "fallback") {
    yield fallbackReplace(translate);
    return { outcome: "fallback", agent, output: null };
  }

  // The chat keeps the customer in the conversation (ADR-209): the See all link and the links to an article or a
  // question come only when the customer asked for a link, a page, the source or all the results. A job's link always
  // comes, because the job page is the only place to apply.
  const linkAsked = askedForLink(input.customerMessage);
  let output: OutputSummary | null = null;
  let blocked = false;
  // The answer's words as the customer read them, for the suggestion call only (never stored or logged).
  const answerParts: string[] = [];
  try {
    const guard = createOutputGuard({
      toolResults: agent.toolResults,
      references: agent.references,
      customerMessage: input.customerMessage,
      canary: SYSTEM_PROMPT_CANARY,
      promptText: input.system,
      automaticCards: drawsEveryCard(agent, capacity, deltas.join("")),
      automaticSources: showsAutomaticSources(agent),
    });
    const checked: OutputEvent[] = [];
    for (const delta of deltas) {
      checked.push(...guard.push(delta));
      if (checked.some((event) => event.type === "replace")) break;
    }
    if (!checked.some((event) => event.type === "replace")) checked.push(...guard.finish());
    // A model text that is only card markers (or only what the check removed) leaves no words: the customer would
    // see a card with a name and nothing said. That is an empty answer, so it gets the fixed reply instead.
    const hasWords = checked.some((event) => event.type === "text" && event.text.trim() !== "");
    if (
      !blocked &&
      !hasWords &&
      agent.offers.length === 0 &&
      !checked.some((event) => event.type === "replace")
    ) {
      logger.warn("ai answer had no words after the check");
      yield fallbackReplace(translate);
      output = guard.summary();
      return { outcome: "fallback", agent, output };
    }
    for (const event of checked) {
      if (
        event.type === "source" &&
        event.reference.kind !== "job" &&
        event.reference.kind !== "web" &&
        !linkAsked
      ) {
        continue;
      }
      if (event.type === "text") answerParts.push(event.text);
      yield toStreamEvent(event, translate);
      if (event.type === "replace") {
        blocked = true;
        break;
      }
    }
    output = guard.summary();
    if (blocked) return { outcome: "blocked", agent, output };
  } catch {
    logger.error("ai output check threw");
    // Nothing but done may follow a replace, so a second one is not sent.
    if (!blocked) yield fallbackReplace(translate);
    return { outcome: "blocked", agent, output };
  }

  // The confirm card of a propose tool, after the checked answer: the last offer of this message, and only when
  // the answer was let through (a replaced answer sends nothing but `done`).
  const offer = agent.offers.at(-1);
  const { memory } = input;
  if (offer !== undefined && input.confirmCard !== undefined) {
    const card = await input.confirmCard(offer);
    if (card !== null) {
      yield { type: "confirm", card };
      const key = offerKey(offer);
      if (key !== null) memory?.offer([key]);
    }
  }

  // "Forget it" (ADR-249): the fixed line, after the answer, once the memory was really deleted.
  if (agent.toolUses.some((use) => use.tool === FORGET_TOOL)) {
    yield {
      type: "notice",
      key: MEMORY_MESSAGE_KEYS.forgotten,
      text: translate(MEMORY_MESSAGE_KEYS.forgotten),
    };
  }

  // The question whether to remember the buyer (ADR-249): after the first full answer of this chat that ran a search,
  // never beside a confirm card. Its two buttons take the place of the others on this answer.
  const askMemory =
    input.buyerMemory?.ask === true &&
    memory !== undefined &&
    memory.searched() &&
    !memory.askedMemory() &&
    agent.outcome === "answered" &&
    agent.offers.length === 0 &&
    !agent.toolsRan.includes(FORGET_TOOL);
  if (askMemory) {
    memory.markMemoryAsked();
    yield {
      type: "notice",
      key: MEMORY_MESSAGE_KEYS.ask,
      text: translate(MEMORY_MESSAGE_KEYS.ask),
    };
  }

  // The offer of daily match emails (ADR-250): the same rules as the memory question, for a remembered buyer, never on the
  // message that asked that question. With a verified email, the offer and its two buttons in place of the others;
  // without one, the line about adding an email (once ever per customer), and the buttons as usual.
  const emailsOffer: EmailsOffer | null =
    !askMemory &&
    input.matchEmails?.offer === true &&
    memory !== undefined &&
    memory.searched() &&
    !memory.askedEmails() &&
    agent.outcome === "answered" &&
    agent.offers.length === 0 &&
    !agent.toolsRan.includes(FORGET_TOOL)
      ? await emailsOfferFor(input.matchEmails)
      : null;
  if (emailsOffer !== null && memory !== undefined) {
    memory.markEmailsAsked();
    const key =
      emailsOffer === "ask" ? MATCH_EMAIL_MESSAGE_KEYS.ask : MATCH_EMAIL_MESSAGE_KEYS.noEmail;
    yield { type: "notice", key, text: translate(key) };
  }
  const fixedButtons = askMemory || emailsOffer === "ask";

  // The reply buttons come last, only after an answer that was let through, and never beside a confirm card. They
  // follow what the chat remembers (ADR-206): the areas that narrow a big result, an offer once per record.
  const current = memory?.searched() === true ? memory.current() : null;
  const fixed = pickReplies(agent, translate, {
    ...(memory === undefined ? {} : { areas: memory.narrowAreas() }),
    ...(memory === undefined ? {} : { offered: (key: string) => memory.wasOffered(key) }),
  });
  // The AI's suggestions only after a full answer, never beside a confirm card or a limit notice. If they fail, the
  // fixed buttons show as before.
  const answer = answerParts.join("").trim();
  const suggested =
    !fixedButtons &&
    input.suggest !== undefined &&
    agent.outcome === "answered" &&
    agent.offers.length === 0 &&
    !agent.truncated &&
    answer !== ""
      ? await input.suggest({
          customerMessage: input.customerMessage,
          answer,
          listed: listedText(agent.listed),
          signal: input.signal,
        })
      : null;
  // A suggestion that names a place or a kind of property must find it in what the searches listed (ADR-175 amendment).
  const suggestions =
    suggested === null
      ? []
      : checkSuggestions(suggested.texts, {
          sources: [input.customerMessage, answer],
          taken: capacity === "moderate" ? [] : fixed.map((reply) => reply.text),
          most: suggestionsMax(capacity),
          listed: agent.listed,
          zones: agent.listed.searched ? await getZones() : [],
        });
  const replies = askMemory
    ? consentReplies(translate)
    : emailsOffer === "ask"
      ? emailsReplies(translate)
      : withSuggestions(fixed, suggestions, capacity);
  if (replies.length > 0) yield { type: "replies", items: replies };
  const cards = agent.references.filter(
    (reference): reference is CardReference =>
      reference.kind === "home" || reference.kind === "project",
  );
  memory?.offer(offeredByReplies(replies, cards));
  const link =
    current === null || agent.offers.length > 0 || !linkAsked
      ? null
      : seeAllLink(current, translate);
  if (link !== null) yield { type: "see_all", text: link.text, href: link.href };

  if (agent.noticeKey !== null && agent.outcome === "limit") {
    yield { type: "notice", key: agent.noticeKey, text: translate(agent.noticeKey) };
  }
  // The state for the next message, only after an answer that was let through. It also keeps the one home or project
  // the chat is about, from the tools that ran (buyer interest points, AI-BUG-002); nothing in the prompt reads it.
  memory?.rememberAbout(aboutAfter(agent, memory.aboutBefore()));
  const token = memory === undefined ? null : signChatState(memory.next(), new Date(), input.owner);
  if (token !== null) yield { type: "state", token };
  return { outcome: agent.outcome, agent, output, extraUsage: suggested?.usage ?? null };
}

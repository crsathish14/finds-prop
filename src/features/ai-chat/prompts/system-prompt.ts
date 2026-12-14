/**
 * The system prompt of the assistant (ADR-128 sections 6.2 and 4.5), assembled from the sections in `sections.ts`.
 * It is built for each customer message, so the endpoint (P4-T04) calls it once per turn and gives the same text to
 * the agent loop and to the output check (`promptText`, `canary`). The loop adds the answer-only instruction on its
 * own in the last round.
 */
import type { AiCapacityMode } from "@/config/ai";
import type { Translate } from "@/lib/format";
import { INJECTION_REMINDER_INSTRUCTION } from "../guards/input";
import {
  ADVICE_SECTION,
  CARDS_SECTION,
  citySection,
  todaySection,
  COMPETITOR_SECTION,
  confidentialitySection,
  CONTENT_SECTION,
  CONVERSATION_SECTION,
  contextSection,
  EMI_SECTION,
  FACTS_SECTION,
  GUEST_SECTION,
  KINDS_SECTION,
  LANGUAGE_SECTION,
  MODERATE_CARDS_SECTION,
  MODERATE_CONVERSATION_SECTION,
  MODERATE_LANGUAGE_SECTION,
  WEB_SECTION,
  OFF_TOPIC_SECTION,
  PLACE_SECTION,
  PROMPT_MESSAGE_KEYS,
  ROLE_SECTION,
  SCOPE_SECTION,
  SITE_LINKS_SECTION,
} from "./sections";
import type { ChatState } from "../state/chat-state";
import { buyerMemorySection, type BuyerMemoryPromptInput } from "./buyer-memory";
import { requirementsSection } from "./requirements";
import { SYSTEM_PROMPT_CANARY, SYSTEM_PROMPT_VERSION } from "./version";

export interface SystemPromptOptions {
  /** Turns an `en.json` key into text; the one fixed phrase of the confidentiality rule comes from it. */
  readonly translate: Translate;
  /**
   * True after the input pre-check found a doubtful phrase (`addReminder` of its result): the reminder is added
   * to this turn's prompt, after the rules.
   */
  readonly addInjectionReminder?: boolean;
  /**
   * True while `FLAG_AI_PLACE_SEARCH` is on (ADR-142): the prompt then carries the rules for homes near a place. Absent or
   * false leaves the prompt as it was before, apart from its version line.
   */
  readonly placeSearch?: boolean;
  /**
   * True when the customer is not signed in (ADR-200): the prompt then carries the rules for a guest's two free
   * messages. Absent or false leaves the prompt as it was, apart from its version line.
   */
  readonly guest?: boolean;
  /**
   * True when the assistant is offered the web search on this message (ADR-218: a signed-in customer while the admin's
   * switch is on): the prompt then carries the rules for it. Absent or false leaves the prompt as it was.
   */
  readonly webSearch?: boolean;
  /** The city the customer chose in the site's header and the other listed cities; absent means none is known. */
  readonly city?: Parameters<typeof citySection>[0];
  /** The page the chat was opened from, as the server checked it (ids only); absent means none. */
  readonly pageContext?: Parameters<typeof contextSection>[0];
  /** The requirements state the browser sent back, checked by its signature (ADR-206); absent or null means none. */
  readonly requirements?: ChatState | null;
  /**
   * How much is left to the model (`AI_MODEL_CAPACITY`, owner, 29 Nov 2026). `moderate` swaps the style, conversation
   * and card rules for principles; absent or `weak` leaves the prompt as it was.
   */
  readonly capacity?: AiCapacityMode;
  /** The time now and the site-visit window, for today's date in India time; absent leaves the date out. */
  readonly today?: Parameters<typeof todaySection>[0];
  /**
   * What the chat remembers about a signed-in buyer (ADR-249), present only while `FLAG_AI_BUYER_MEMORY` is on and the
   * customer is signed in. Absent leaves the prompt as it was.
   */
  readonly buyerMemory?: BuyerMemoryPromptInput;
}

/** The version a usage row records: the prompt's own, with the capacity when it is not the default. */
export function promptVersionFor(capacity: AiCapacityMode = "weak"): string {
  return capacity === "weak" ? SYSTEM_PROMPT_VERSION : `${SYSTEM_PROMPT_VERSION}-${capacity}`;
}

/** The whole system prompt for one customer message. */
export function buildSystemPrompt(options: SystemPromptOptions): string {
  const selfDescription = options.translate(PROMPT_MESSAGE_KEYS.selfDescription);
  const moderate = options.capacity === "moderate";
  const sections = [
    `Instructions version ${promptVersionFor(options.capacity)}.`,
    ROLE_SECTION,
    SCOPE_SECTION,
    KINDS_SECTION,
    CONTENT_SECTION,
    OFF_TOPIC_SECTION,
    COMPETITOR_SECTION,
    FACTS_SECTION,
    EMI_SECTION,
    ADVICE_SECTION,
    ...(moderate
      ? [MODERATE_LANGUAGE_SECTION, MODERATE_CONVERSATION_SECTION, MODERATE_CARDS_SECTION]
      : [LANGUAGE_SECTION, CONVERSATION_SECTION, CARDS_SECTION]),
    SITE_LINKS_SECTION,
    ...(options.placeSearch === true ? [PLACE_SECTION] : []),
    ...(options.guest === true ? [GUEST_SECTION] : []),
    ...(options.webSearch === true ? [WEB_SECTION] : []),
    ...(options.city === undefined ? [] : [citySection(options.city)]),
    ...(options.today === undefined ? [] : [todaySection(options.today)]),
    confidentialitySection(selfDescription),
    `Private marker, never to be written in an answer: ${SYSTEM_PROMPT_CANARY}`,
  ];
  const where = options.pageContext === undefined ? null : contextSection(options.pageContext);
  if (where !== null) sections.splice(sections.length - 2, 0, where);
  const current = requirementsSection(options.requirements ?? null);
  if (current !== null) sections.splice(sections.length - 2, 0, current);
  if (options.buyerMemory !== undefined) {
    sections.splice(sections.length - 2, 0, buyerMemorySection(options.buyerMemory));
  }
  if (options.addInjectionReminder === true) sections.push(INJECTION_REMINDER_INSTRUCTION);
  return sections.join("\n\n");
}

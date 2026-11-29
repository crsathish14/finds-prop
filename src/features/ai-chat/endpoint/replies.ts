import { AI_REPLY_BUTTONS_MAX, type AiCapacityMode } from "@/config/ai";
import type { Translate } from "@/lib/format";
import type { AgentDone } from "../agent-types";

/**
 * The reply buttons under an answer (ADR-175). The SERVER picks them from what the turn returned; the model never
 * writes them, because this model does not reliably write markers. Each one is fixed, translated wording from
 * `en.json`, and a click sends the same words as the customer's next message, so every button is something the
 * customer could have typed. Nothing here sends, books or submits anything: "enquire" only makes the assistant
 * prepare the card, and only the customer pressing Send sends it.
 */

/** The `en.json` keys of the buttons, written out as literals so the message check finds each one in use. */
export const REPLY_MESSAGE_KEYS = {
  enquireHome: "ai.replies.enquireHome",
  workOutEmi: "ai.replies.workOutEmi",
  similarHomes: "ai.replies.similarHomes",
  compareHomes: "ai.replies.compareHomes",
  enquireProject: "ai.replies.enquireProject",
  siteVisit: "ai.replies.siteVisit",
} as const;

export interface ReplyItem {
  /** The name of the button, stable across languages. */
  readonly key: string;
  /** The words on the button and the message a click sends. */
  readonly text: string;
}

/** Tools whose answers get no buttons: the answer is a sum or a comparison, not a list to act on. */
const NO_REPLY_TOOLS = ["calculate_emi", "compare_properties"] as const;

/** One button: its stable name and its fixed words. */
export function replyItem(key: keyof typeof REPLY_MESSAGE_KEYS, translate: Translate): ReplyItem {
  return { key, text: translate(REPLY_MESSAGE_KEYS[key]) };
}

/** The name of an area button (owner, 29 Nov 2026): its words are the area's name, which a click sends. */
export const AREA_REPLY_KEY = "narrowArea";

/** The name of a button the AI suggested (owner, 29 Nov 2026): its words are the AI's, checked by `suggestions.ts`. */
export const SUGGESTED_REPLY_KEY = "suggested";

/**
 * What the chat remembers that changes the buttons (ADR-206). `areas`: the areas a big result of this message offers
 * as buttons (`narrow.ts`), each a place name from the listings, which a click sends as the customer's answer to the
 * narrowing question. `offered`: whether an enquiry or a site visit was already offered for a record (`home:ID`,
 * `project:SLUG`), so it is offered once.
 *
 * There is no Show more button (owner, 29 Nov 2026): a list ends with a question that narrows it, and the next page
 * comes only when the customer asks for more.
 */
export interface ReplyMemory {
  readonly areas?: readonly string[];
  readonly offered?: (key: string) => boolean;
}

/** The area buttons, at most three (a reply row holds three). */
function areaReplies(areas: readonly string[] | undefined): ReplyItem[] {
  return (areas ?? []).slice(0, 3).map((name) => ({ key: AREA_REPLY_KEY, text: name }));
}

/**
 * The one fixed button kept beside the AI's suggestions (owner, 29 Nov 2026: one fixed and up to three from the AI):
 * the enquiry about the home or project the customer opened, else the first area of a big result, else compare; none
 * otherwise (the EMI, similar homes and a site visit are left to the suggestions).
 */
const PRIMARY_KEYS = ["enquireHome", "enquireProject", AREA_REPLY_KEY, "compareHomes"] as const;

/**
 * The buttons to show: the fixed ones as picked when the AI suggested none; otherwise the one primary fixed button
 * (if any) and the suggestions, at most `AI_REPLY_BUTTONS_MAX` in all. A suggestion's words are the AI's own, checked
 * by `checkSuggestions`.
 */
export function withSuggestions(
  fixed: readonly ReplyItem[],
  suggestions: readonly string[],
  capacity: AiCapacityMode = "weak",
): ReplyItem[] {
  if (suggestions.length === 0) return [...fixed];
  // A moderate model writes every button (owner, 29 Nov 2026): no fixed one beside its own.
  const primary =
    capacity === "moderate"
      ? []
      : PRIMARY_KEYS.flatMap((key) => fixed.filter((reply) => reply.key === key)).slice(0, 1);
  return [...primary, ...suggestions.map((text) => ({ key: SUGGESTED_REPLY_KEY, text }))].slice(
    0,
    AI_REPLY_BUTTONS_MAX,
  );
}

/** The lookups of one home or one project the customer asked about: only after one of them is an enquiry offered. */
const DETAIL_TOOLS = ["get_property", "get_project"] as const;

/**
 * The buttons for a finished answer, from the records the tools returned this turn: one home, several homes, or one
 * project. No buttons for a turn that ended with a proposal (the customer sees the confirm card), for an answer
 * that was cut short, for an EMI sum or a comparison, for several projects, or for a mix of homes and projects.
 *
 * An enquiry or a site visit is offered only after the customer looked at one home or one project in detail (ADR-204):
 * a list of search results gets ways to keep looking (the areas that narrow a big result, compare, similar homes, an
 * EMI sum for a home for sale), never an enquiry.
 */
export function pickReplies(
  agent: AgentDone,
  translate: Translate,
  memory: ReplyMemory = {},
): ReplyItem[] {
  if (agent.outcome !== "answered" || agent.offers.length > 0) return [];
  if (NO_REPLY_TOOLS.some((name) => agent.toolsRan.includes(name))) return [];
  const homes = new Set<string>();
  const rented = new Set<string>();
  const projects = new Set<string>();
  for (const reference of agent.references) {
    if (reference.kind === "home") {
      homes.add(reference.homeId);
      if (reference.forRent === true) rented.add(reference.homeId);
    } else if (reference.kind === "project") projects.add(reference.slug);
  }
  const detail = DETAIL_TOOLS.some((name) => agent.toolsRan.includes(name));
  const offered = (key: string) => memory.offered?.(key) ?? false;
  const areas = areaReplies(memory.areas);
  if (projects.size === 0 && homes.size === 1) {
    const [homeId] = homes;
    // A loan is for buying: a home for rent gets no EMI button.
    const keepLooking = [
      ...(rented.has(homeId ?? "") ? [] : [replyItem("workOutEmi", translate)]),
      replyItem("similarHomes", translate),
    ];
    return detail && !offered(`home:${homeId}`)
      ? [replyItem("enquireHome", translate), ...keepLooking]
      : keepLooking;
  }
  if (projects.size === 0 && homes.size > 1) {
    return areas.length > 0 ? areas : [replyItem("compareHomes", translate)];
  }
  if (homes.size === 0 && projects.size === 1 && detail) {
    const [slug] = projects;
    return offered(`project:${slug}`)
      ? []
      : [replyItem("enquireProject", translate), replyItem("siteVisit", translate)];
  }
  // Several projects, or homes and projects together: the areas of a big result.
  if (homes.size + projects.size > 1) return areas;
  return [];
}

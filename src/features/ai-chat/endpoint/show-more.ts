import "server-only";
import { z } from "zod";
import { AI_MAX_CARDS_PER_ANSWER, TOOL_TIMEOUT_MS } from "@/config/ai";
import type { Translate } from "@/lib/format";
import { logger } from "@/server/logger";
import { signChatState, type ChatState, type RememberedSearch } from "../state/chat-state";
import { createTurnMemory } from "../state/memory";
import { runTool } from "../tools/run";
import type { AnyAiChatTool, CardReference, ToolOutcome } from "../tools/types";
import type { ChatStreamEvent } from "./events";
import { replyItem } from "./replies";
import { FALLBACK_HREF } from "./turn";

/**
 * The Show more button (ADR-206): the next page of the chat's current search, served from the requirements state with
 * no model call, so it costs nothing and never repeats a home. The search tool runs exactly as the model would call it,
 * with the remembered filters and `page: "next"`, so the page has the same filters, the same visibility and the same
 * ranking. The answer is one fixed line from `en.json` and the cards; nothing the model wrote is in it.
 *
 * The button is no longer offered (owner, 29 Nov 2026: a list ends with a question that narrows it); this still serves
 * a press of the button under an older answer kept in the browser tab.
 */

/** The fixed lines of this answer, as `en.json` keys written out so the message check finds them. */
export const MORE_MESSAGE_KEYS = {
  homes: "ai.more.homes",
  projects: "ai.more.projects",
  /** A page of the home search that holds homes and projects (ADR-215). */
  matches: "ai.more.matches",
  none: "ai.more.none",
  fallback: "ai.fallback",
} as const;

/** The page a search result holds: its ids, how many it has shown so far and how many match. */
const pageSchema = z.object({
  total: z.number().nonnegative(),
  shownSoFar: z.number().nonnegative(),
  homes: z.array(z.object({ homeId: z.string() })).optional(),
  projects: z.array(z.object({ slug: z.string() })).optional(),
});

export type ShowMoreState = ChatState & { readonly search: RememberedSearch };

/** Whether a press of Show more can be served from this state: a remembered search of a tool this chat has. */
export function canShowMore(
  state: ChatState | null,
  tools: readonly AnyAiChatTool[],
): state is ShowMoreState {
  const search = state?.search ?? null;
  return search !== null && tools.some((tool) => tool.name === search.tool);
}

/** The tool call, given up after `TOOL_TIMEOUT_MS` like any call of the agent loop. */
async function runWithin(call: () => Promise<ToolOutcome>): Promise<ToolOutcome | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), TOOL_TIMEOUT_MS);
  });
  try {
    return await Promise.race([call(), late]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The remembered filters as the tool takes them today: a search remembered before ADR-246 (a state lives 12 hours) has
 * one `propertyType`, which is now the list `propertyTypes`.
 */
export function currentFilters(
  filters: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  if (!("propertyType" in filters) || "propertyTypes" in filters) return { ...filters };
  const { propertyType, ...rest } = filters;
  return { ...rest, propertyTypes: typeof propertyType === "string" ? [propertyType] : null };
}

export interface ShowMoreSummary {
  readonly outcome: "answered" | "fallback";
  readonly toolsRan: readonly string[];
}

export async function* showMoreEvents(input: {
  readonly tools: readonly AnyAiChatTool[];
  readonly translate: Translate;
  readonly signedIn: boolean;
  /** The customer's owner tag (AI-BUG-003): the next state is signed for it. Absent means a guest. */
  readonly owner?: string;
  readonly state: ShowMoreState;
}): AsyncGenerator<ChatStreamEvent, ShowMoreSummary> {
  const { translate, state } = input;
  const search = state.search;
  const memory = createTurnMemory(state);
  const outcome = await runWithin(() =>
    runTool(
      input.tools,
      { name: search.tool, input: { ...currentFilters(search.filters), page: "next" } },
      { translate, locale: "en", signedIn: input.signedIn, search: memory },
    ),
  );
  const page = outcome?.status === "ok" ? pageSchema.safeParse(outcome.output) : null;
  if (outcome === null || outcome.status !== "ok" || page === null || !page.success) {
    logger.warn("ai chat show more could not be served", {
      code: outcome === null ? "timeout" : outcome.status === "ok" ? "shape" : outcome.code,
    });
    yield {
      type: "replace",
      key: MORE_MESSAGE_KEYS.fallback,
      text: translate(MORE_MESSAGE_KEYS.fallback),
      href: FALLBACK_HREF,
    };
    return { outcome: "fallback", toolsRan: [search.tool] };
  }

  // The cards of this page only: the slightly-above-budget home is not part of the ranked list. The home search's
  // page may hold projects too (ADR-215).
  const homes = search.tool === "search_properties";
  const homeIds = new Set((page.data.homes ?? []).map((home) => home.homeId));
  const projectSlugs = new Set((page.data.projects ?? []).map((project) => project.slug));
  const cards = outcome.references
    .filter(
      (reference): reference is CardReference =>
        (reference.kind === "home" && homeIds.has(reference.homeId)) ||
        (reference.kind === "project" && projectSlugs.has(reference.slug)),
    )
    .slice(0, AI_MAX_CARDS_PER_ANSWER);
  const values = { count: cards.length, shown: page.data.shownSoFar, total: page.data.total };
  const homeCards = cards.filter((card) => card.kind === "home").length;
  const key =
    cards.length === 0
      ? MORE_MESSAGE_KEYS.none
      : homeCards > 0 && homeCards < cards.length
        ? MORE_MESSAGE_KEYS.matches
        : homeCards > 0
          ? MORE_MESSAGE_KEYS.homes
          : MORE_MESSAGE_KEYS.projects;
  yield { type: "text", text: translate(key, values) };
  for (const reference of cards) yield { type: "card", reference };

  // No Show more button any more (owner, 29 Nov 2026): the next page comes only when the customer asks for it.
  const replies = homes && cards.length > 1 ? [replyItem("compareHomes", translate)] : [];
  if (replies.length > 0) yield { type: "replies", items: replies };
  // A page of search results puts several homes in view, so the chat is no longer about one (AI-BUG-002).
  memory.rememberAbout(null);
  const token = signChatState(memory.next(), new Date(), input.owner);
  if (token !== null) yield { type: "state", token };
  return { outcome: "answered", toolsRan: [search.tool] };
}

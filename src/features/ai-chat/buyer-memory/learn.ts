import "server-only";
import type { PropertyType } from "@/config/search-options";
import { logger } from "@/server/logger";
import type { AgentDone } from "../agent-types";
import type { RememberedSearch } from "../state/chat-state";
import { offerKey } from "../state/offers";
import {
  BUYER_MEMORY_LIST_MAX,
  isListingKey,
  needsFromSearch,
  type BuyerMemory,
  type BuyerMemoryUpdate,
} from "./needs";
import type { BuyerMemoryStore } from "./store";

/**
 * What one message taught the memory (ADR-249), worked out after the answer from facts only, never from what anyone
 * wrote:
 * - the needs of the search this message ran (its filters, as the signed state keeps them);
 * - liked: the homes and projects `save_listing` saved and the ones an enquiry or a site visit was prepared for in this
 *   message, and the customer's saved list (the hearts on the site, ADR-227/228);
 * - the kinds of the newly liked ones, read through the public pages' own cached reads.
 * Opening a card is not a like (owner, 13 Dec 2026). The skipped list and the move-in time and note are written by
 * their tools during the message (`tools.ts`).
 */

/** The tools whose result names a home or project the customer chose to keep. */
const SAVE_TOOL = "save_listing";

/** The most kinds looked up for new likes in one message, so the work after the answer stays small. */
const KIND_LOOKUPS_MAX = 5;

export interface LearnReads {
  /** The customer's saved homes and projects as listing keys, newest first (their own list, their own session). */
  readonly savedKeys: () => Promise<readonly string[]>;
  /** The kinds of one home or project, from its public page read; none when it cannot be read. */
  readonly kindsOf: (key: string) => Promise<readonly PropertyType[]>;
}

/** The homes and projects this message saved or prepared an enquiry or a visit for, as listing keys. */
export function likedThisTurn(agent: Pick<AgentDone, "toolUses" | "offers">): string[] {
  const liked: string[] = [];
  const add = (key: string | null) => {
    if (key !== null && isListingKey(key) && !liked.includes(key)) liked.push(key);
  };
  for (const use of agent.toolUses) {
    if (use.tool !== SAVE_TOOL) continue;
    for (const card of use.cards) {
      add(card.kind === "home" ? `home:${card.homeId}` : `project:${card.slug}`);
    }
  }
  for (const offer of agent.offers) add(offerKey(offer));
  return liked;
}

/**
 * The update for one message, or null when it learned nothing. `search` is the search this message ran (null when none
 * ran), `memory` the row as it was read before the message.
 */
export async function updateFromTurn(input: {
  readonly memory: BuyerMemory;
  readonly search: RememberedSearch | null;
  readonly agent: Pick<AgentDone, "toolUses" | "offers">;
  readonly reads: LearnReads;
}): Promise<BuyerMemoryUpdate | null> {
  const { memory, search, agent, reads } = input;
  const needs = search === null ? {} : needsFromSearch(search.tool, search.filters);
  let saved: readonly string[] = [];
  try {
    saved = (await reads.savedKeys()).filter(isListingKey);
  } catch (error) {
    logger.warn("ai buyer memory could not read the saved list", { error });
  }
  const liked = [...likedThisTurn(agent), ...saved.filter((key) => !memory.liked.includes(key))]
    .filter((key, index, all) => all.indexOf(key) === index)
    .slice(0, BUYER_MEMORY_LIST_MAX);
  const fresh = liked.filter((key) => !memory.liked.includes(key));
  const likedKinds = new Set<PropertyType>();
  for (const key of fresh.slice(0, KIND_LOOKUPS_MAX)) {
    try {
      for (const kind of await reads.kindsOf(key)) likedKinds.add(kind);
    } catch (error) {
      logger.warn("ai buyer memory could not read a liked kind", { error });
    }
  }
  const update: BuyerMemoryUpdate = {
    ...(Object.keys(needs).length > 0 ? { needs } : {}),
    ...(fresh.length > 0 ? { liked: fresh } : {}),
    ...(likedKinds.size > 0 ? { likedKinds: [...likedKinds] } : {}),
  };
  return Object.keys(update).length === 0 ? null : update;
}

/**
 * Keeps what one message taught, for a customer who agreed. It runs after the last event, so nothing the customer sees
 * waits for it, and a failure is logged (with no need value) and changes nothing.
 */
export async function learnAfterTurn(input: {
  readonly store: BuyerMemoryStore;
  readonly memory: BuyerMemory | null;
  readonly search: RememberedSearch | null;
  readonly agent: Pick<AgentDone, "toolUses" | "offers" | "toolsRan">;
  readonly reads: LearnReads;
}): Promise<void> {
  const { memory } = input;
  if (memory === null || memory.consentedAt === null) return;
  // "Forget it" in this message: nothing of it is kept again.
  if (input.agent.toolsRan.includes("forget_me")) return;
  try {
    const update = await updateFromTurn({ ...input, memory });
    if (update !== null) await input.store.learn(update);
  } catch (error) {
    logger.error("ai buyer memory could not be kept", { error });
  }
}

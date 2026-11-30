import "server-only";
import type { InterestItem } from "@/server/audit/buyer-interest";
import type { AgentDone } from "./agent-types";
import { offerKey } from "./state/offers";
import type { CardReference } from "./tools/types";

/**
 * Buyer interest points from one chat message (ADR-226), read only from the tools that ran and what they returned,
 * never from what anyone wrote. Nothing here changes the chat: it runs after the answer, on the agent's `done` event.
 *
 * - details: each home `get_property` and each project `get_project` returned (1 point, every message);
 * - compare: each home or project `compare_properties` / `compare_projects` compared (2);
 * - emi: `calculate_emi` ran, about the one home or project it is about (2). The tool itself names no home, so that is
 *   the one this message looked up when its lookups returned exactly one; when they returned none, the one the chat
 *   was about before (`aboutBefore`, kept in the chat state, AI-BUG-002); when they returned several, nobody can tell
 *   which one, so none gets them;
 * - builder: `get_builder` ran (1), on the same rule;
 * - visit_days: `propose_site_visit` prepared a visit for a project (3);
 * - saved: `save_listing` saved a home or project (3, ADR-228), as a heart does; a removal names no card and earns none.
 * The database adds "came back on another day" and keeps the other rules.
 */

const DETAIL_TOOLS = new Set(["get_property", "get_project"]);
const COMPARE_TOOLS = new Set(["compare_properties", "compare_projects"]);
/** The tools that put several homes or projects in view, after which the chat is no longer about one. */
const SEARCH_TOOLS = new Set(["search_properties", "search_projects"]);

interface Target {
  readonly kind: "home" | "project";
  readonly key: string;
}

function target(card: CardReference): Target {
  return card.kind === "home"
    ? { kind: "home", key: card.homeId }
    : { kind: "project", key: card.slug };
}

/** The remembered record key (`home:ID`, `project:SLUG`) as a target; null for anything else. */
function fromRecordKey(record: string | null): Target | null {
  if (record === null) return null;
  const split = record.indexOf(":");
  const kind = record.slice(0, split);
  const key = record.slice(split + 1);
  if (split <= 0 || key === "" || (kind !== "home" && kind !== "project")) return null;
  return { kind, key };
}

/** Each home and project this message's lookups (`get_property`, `get_project`) returned, each once. */
function lookedUp(agent: Pick<AgentDone, "toolUses">): Map<string, Target> {
  const found = new Map<string, Target>();
  for (const use of agent.toolUses) {
    if (!DETAIL_TOOLS.has(use.tool)) continue;
    for (const card of use.cards) {
      const one = target(card);
      found.set(`${one.kind}:${one.key}`, one);
    }
  }
  return found;
}

/**
 * The home or project the chat is about after this message, as a record key (AI-BUG-002), from the tools that ran only:
 * - the one this message's lookups returned, when they returned exactly one;
 * - none, when they returned several, or a search or a comparison put several in view;
 * - otherwise (no lookup, e.g. only `calculate_emi` or `get_builder`) the one it was about before.
 */
export function aboutAfter(
  agent: Pick<AgentDone, "toolUses">,
  aboutBefore: string | null,
): string | null {
  const found = lookedUp(agent);
  const [only] = found.values();
  if (found.size === 1 && only !== undefined) return `${only.kind}:${only.key}`;
  if (found.size > 1) return null;
  const several = agent.toolUses.some(
    (use) => (SEARCH_TOOLS.has(use.tool) || COMPARE_TOOLS.has(use.tool)) && use.cards.length > 0,
  );
  return several ? null : aboutBefore;
}

export function chatInterestItems(
  agent: AgentDone,
  aboutBefore: string | null = null,
): InterestItem[] {
  const items: InterestItem[] = [];
  const seen = new Set<string>();
  const add = (kind: "home" | "project", key: string, action: InterestItem["action"]) => {
    const name = `${kind}:${key}:${action}`;
    if (seen.has(name)) return;
    seen.add(name);
    items.push({ kind, key, action, source: "chat" });
  };

  for (const use of agent.toolUses) {
    if (DETAIL_TOOLS.has(use.tool)) {
      for (const card of use.cards) {
        const found = target(card);
        add(found.kind, found.key, "details");
      }
    } else if (COMPARE_TOOLS.has(use.tool)) {
      for (const card of use.cards) {
        const found = target(card);
        add(found.kind, found.key, "compare");
      }
    } else if (use.tool === "save_listing") {
      for (const card of use.cards) {
        const found = target(card);
        add(found.kind, found.key, "saved");
      }
    } else if (use.tool === "propose_site_visit" && use.offer !== null) {
      const key = offerKey(use.offer);
      if (key?.startsWith("project:")) add("project", key.slice("project:".length), "visit_days");
    }
  }

  const detailed = lookedUp(agent);
  const [only] = detailed.values();
  // Exactly one looked up: that one, as before. None: the one the chat was about before. Several: none.
  const about =
    detailed.size === 1 && only !== undefined
      ? only
      : detailed.size === 0
        ? fromRecordKey(aboutBefore)
        : null;
  if (about !== null) {
    if (agent.toolsRan.includes("calculate_emi")) add(about.kind, about.key, "emi");
    if (agent.toolsRan.includes("get_builder")) add(about.kind, about.key, "builder");
  }
  return items;
}

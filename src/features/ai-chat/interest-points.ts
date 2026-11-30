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
 * - emi: `calculate_emi` ran in a message that looked up exactly one home or project, which is the one it is about (2);
 *   the tool itself names no home, and with several looked up nobody can tell which one, so none gets them;
 * - builder: `get_builder` ran in such a message (1), on the same rule;
 * - visit_days: `propose_site_visit` prepared a visit for a project (3);
 * - saved: `save_listing` saved a home or project (3, ADR-228), as a heart does; a removal names no card and earns none.
 * The database adds "came back on another day" and keeps the other rules.
 */

const DETAIL_TOOLS = new Set(["get_property", "get_project"]);
const COMPARE_TOOLS = new Set(["compare_properties", "compare_projects"]);

function target(card: CardReference): { kind: "home" | "project"; key: string } {
  return card.kind === "home"
    ? { kind: "home", key: card.homeId }
    : { kind: "project", key: card.slug };
}

export function chatInterestItems(agent: AgentDone): InterestItem[] {
  const items: InterestItem[] = [];
  const seen = new Set<string>();
  const add = (kind: "home" | "project", key: string, action: InterestItem["action"]) => {
    const name = `${kind}:${key}:${action}`;
    if (seen.has(name)) return;
    seen.add(name);
    items.push({ kind, key, action, source: "chat" });
  };

  const detailed = new Map<string, { kind: "home" | "project"; key: string }>();
  for (const use of agent.toolUses) {
    if (DETAIL_TOOLS.has(use.tool)) {
      for (const card of use.cards) {
        const found = target(card);
        detailed.set(`${found.kind}:${found.key}`, found);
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

  const [only] = detailed.values();
  if (detailed.size === 1 && only !== undefined) {
    if (agent.toolsRan.includes("calculate_emi")) add(only.kind, only.key, "emi");
    if (agent.toolsRan.includes("get_builder")) add(only.kind, only.key, "builder");
  }
  return items;
}

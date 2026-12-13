/**
 * The facts the admin's AI assistant page counts (owner, 29 Nov 2026, AI upgrade piece E): which conversation a message
 * belongs to, what it was about, and the filters of a search that found nothing. Made by code from what the request and
 * the tools hold, never from what the customer wrote: the owner decided no message text is stored. Pure: no reads.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/** The conversation's random id the chat sent, or null for anything that is not a UUID. */
export function chatIdOf(value: unknown): string | null {
  return typeof value === "string" && UUID.test(value) ? value.toLowerCase() : null;
}

/** The topic of each tool, in the order a message's topic is picked: the first that ran wins. */
const TOPICS: readonly (readonly [tool: string, topic: string])[] = [
  ["propose_enquiry", "enquiry"],
  ["propose_project_enquiry", "enquiry"],
  ["propose_site_visit", "site_visit"],
  ["search_properties", "home_search"],
  ["get_property", "home_details"],
  ["compare_properties", "compare"],
  ["search_projects", "project_search"],
  ["get_project", "project_details"],
  ["compare_projects", "compare"],
  ["nearby_places", "places"],
  ["get_builder", "builder"],
  ["research_builder", "builder"],
  ["calculate_emi", "loan_emi"],
  ["search_web", "web_question"],
  ["search_content", "knowledge"],
  ["get_content_item", "knowledge"],
  ["search_jobs", "jobs"],
  ["area_rates", "area_rates"],
  ["list_localities", "localities"],
];

/** What a message was about, from the tools that ran; `other` when none did (a greeting, an answer from knowledge). */
export function topicOf(toolsRan: readonly string[]): string {
  for (const [tool, topic] of TOPICS) if (toolsRan.includes(tool)) return topic;
  return "other";
}

/** The filters a failed search is counted by, and the longest text kept for one. */
const NO_MATCH_KEYS = [
  "locality",
  "city",
  "bhk",
  "maxPrice",
  "listingType",
  "propertyType",
  "status",
] as const;
const NO_MATCH_TEXT_MAX = 60;

/**
 * The filters of a search that found nothing, as the admin page counts them: the tool and the given filters among a few
 * known keys (text cut short, numbers whole), never preferences, keywords or anything else; null when there was none.
 */
export function noMatchOf(
  search: { readonly tool: string; readonly filters: Readonly<Record<string, unknown>> } | null,
): Record<string, string | number> | null {
  if (search === null) return null;
  const kept: Record<string, string | number> = { tool: search.tool };
  // Several kinds of one search (ADR-246) are counted under the one kind key the admin page reads, as "villa or house".
  const kinds = search.filters["propertyTypes"];
  const kindText = Array.isArray(kinds)
    ? kinds
        .filter((kind): kind is string => typeof kind === "string" && kind.trim() !== "")
        .join(" or ")
    : "";
  const filters = kindText === "" ? search.filters : { ...search.filters, propertyType: kindText };
  for (const key of NO_MATCH_KEYS) {
    const value = filters[key];
    if (typeof value === "string" && value.trim() !== "") {
      kept[key] = value.trim().replace(/\s+/gu, " ").slice(0, NO_MATCH_TEXT_MAX);
    } else if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
      kept[key] = Math.floor(value);
    }
  }
  return kept;
}

import { createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en.json";
import type { Translate } from "@/lib/format";
import { buildSystemPrompt } from "../system-prompt";

// UT-ai-fixed-cost (ADR-143 section 6.3, ADR-128 section 7): every model call carries the system prompt and the tool
// list, so their size is a cost the customer never sees. This test measures both and holds them under a ceiling, so a
// change that makes them much larger has to say so here. It counts characters, which is what the code can see: a model
// token is about three to four characters of this kind of text, so the estimates are an approximation (the real
// figure is the input token count the provider reports, kept in the usage row and printed in the eval report under
// "Model use"). The reads are stand-ins; nothing here touches a network.

vi.mock("@/server/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock("@/server/env", () => ({
  env: { RATE_LIMIT_HMAC_SECRET: "a-made-up-secret-of-thirty-two-chars!" },
}));
vi.mock("@/server/auth/get-session-view", () => ({ getSessionView: vi.fn() }));
vi.mock("@/features/search", async () => {
  const { DEFAULT_RADIUS_KM, DEFAULT_SORT, DEFAULT_VIEW } =
    await import("@/features/search/schemas");
  const { NEARBY_RADIUS_KM, nearbyHomesToShow, nearbySearchParams, wantsNearby } =
    await import("@/features/search/nearby");
  return {
    getSearchResults: vi.fn(),
    DEFAULT_RADIUS_KM,
    DEFAULT_SORT,
    DEFAULT_VIEW,
    NEARBY_RADIUS_KM,
    nearbyHomesToShow,
    nearbySearchParams,
    wantsNearby,
  };
});
// The saved list tools (ADR-228) read the customer's own list through the saved feature; a stand-in here.
vi.mock("@/features/saved", () => ({
  savedRefs: vi.fn(async () => []),
  saveHome: vi.fn(),
  saveProject: vi.fn(),
  unsaveHome: vi.fn(),
  unsaveProject: vi.fn(),
  savedStore: vi.fn(),
  savedProjectStore: vi.fn(),
}));
vi.mock("@/features/property", async () => {
  const { amenityList, perSqftRupees } = await import("@/features/property/view");
  return { getProperty: vi.fn(), amenityList, perSqftRupees };
});
vi.mock("@/features/projects", async () => {
  const { bhkSizes, priceOf, TREND_MONTHS } = await import("@/features/projects/view");
  const { isProjectSlug } = await import("@/features/projects/address");
  const { OFFER_TYPES, PRICE_TYPES, PROJECT_STATUSES } =
    await import("@/features/projects/schemas");
  const { visitDateProblem } = await import("@/features/projects/lead-view");
  return {
    getProjects: vi.fn(),
    getProject: vi.fn(),
    bhkSizes,
    priceOf,
    TREND_MONTHS,
    isProjectSlug,
    visitDateProblem,
    OFFER_TYPES,
    PRICE_TYPES,
    PROJECT_STATUSES,
    PROJECT_LIST_LIMIT: 60,
  };
});
vi.mock("@/features/compare", async () => {
  const { COMPARE_MAX, COMPARE_MIN } = await import("@/features/compare/store");
  return { getComparedHomes: vi.fn(), COMPARE_MAX, COMPARE_MIN };
});
vi.mock("../../queries", () => ({
  getLocalityCounts: vi.fn(),
  getBuilderDirectory: vi.fn(),
  getBuilderProfile: vi.fn(),
  ownsHome: vi.fn(),
}));
vi.mock("@/features/builder-research", async () => {
  const { QUESTION_TOPICS } = await import("@/features/builder-research/topics");
  return { QUESTION_TOPICS, researchBuilder: vi.fn() };
});
vi.mock("@/features/careers", async () => {
  const { EMPLOYMENT_TYPES, WORK_MODES } = await import("@/features/careers/constants");
  return { EMPLOYMENT_TYPES, WORK_MODES };
});
vi.mock("../../content-queries", () => ({
  searchContent: vi.fn(),
  readContentItem: vi.fn(),
  searchJobs: vi.fn(),
}));
vi.mock("../../ask-about-button", () => ({ AskAboutButton: () => null }));
// The match emails' page and service-role handlers (ADR-250) are not part of what this test measures.
vi.mock("../../match-emails/stop-screen", () => ({
  MatchEmailsStopScreen: () => null,
  matchEmailsStopTitle: async () => "",
}));
vi.mock("../../match-emails/service", () => ({
  handleMatchEmails: vi.fn(),
  handleStopMatchEmails: vi.fn(),
}));
vi.mock("../../chat-screen", () => ({
  AiChatScreen: () => null,
  AiChatScreenSkeleton: () => null,
}));

const { AI_CHAT_TOOLS, toolDefinitions } = await import("@/features/ai-chat");
const { createBuyerMemoryTools } = await import("@/features/ai-chat/buyer-memory/tools");

/** The three buyer memory tools (ADR-249), offered only to a customer who agreed; the store is never reached here. */
const MEMORY_TOOLS = createBuyerMemoryTools(async () => {
  throw new Error("no store in this test");
});

/** A full memory (ADR-249): every need known, the longest note and both lists full. */
const FULL_MEMORY = {
  needs: {
    areas: ["Valasaravakkam", "Porur", "Virugambakkam", "Ramapuram", "Alapakkam"],
    city: "Chennai",
    kinds: ["plot", "villa", "house"] as ("plot" | "villa" | "house")[],
    bedrooms: 3,
    budgetMin: 4_000_000,
    budgetMax: 9_500_000,
    deal: "sale" as const,
    status: "ready_to_move" as const,
    moveIn: "within_6_months" as const,
    note: "Family of four with two school-going children and grandparents; both work in Guindy, near the metro".slice(
      0,
      120,
    ),
  },
  liked: Array.from({ length: 30 }, (_, index) => `home:k3x9a2b${index}`),
  likedKinds: ["plot", "villa"] as ("plot" | "villa")[],
  skipped: Array.from({ length: 30 }, (_, index) => `home:m4y8b3c${index}`),
  consentedAt: "2026-12-13T10:00:00Z",
  declinedAt: null,
};

const translate = createTranslator({ locale: "en", messages: en }) as unknown as Translate;

/** The names of the tools the content pull requests added (ADR-143 section 6), to tell their share. */
const CONTENT_TOOL_NAMES = ["search_content", "search_jobs", "get_content_item"];

/**
 * Ceilings in characters, about 10% above what was measured on 21 Nov 2026 (the numbers are in
 * `docs/ai-chat-run-ledger.md`). A change that passes them has made the fixed cost of every message noticeably
 * larger: raise the figure here in the same pull request and say why.
 */
// Raised from 11_200 on 23 Nov 2026 (ADR-174): the conversation section adds about 2,000 characters on purpose.
// Raised from 13_000 on 27 Nov 2026 (ADR-213): the greeting, answer-first and general-knowledge rules add about 1,000
// characters on purpose; measured 13,976.
// Raised from 15_000 on 5 Dec 2026 (prompt 2026-12-05.1): a question about a place must also search the articles
// about it (the chat had answered "no homes in Thiruvallur" while a Thiruvallur guide was published); the rule adds
// about 270 characters, and the longest prompt measured 18,048 against the old 17,800.
// Raised from 15_500 on 13 Dec 2026 (ADR-246, prompt 2026-12-13.1, owner: quality over cost): the every-kind section
// (close kinds searched together, a different kind said plainly, an estimated total said to be an estimate) adds about
// 960 characters to every prompt; measured 15,364 for the plain prompt and 19,102 for the longest against the old 18,300.
// Raised from 17_000 on 13 Dec 2026 (ADR-248, AI first-time buyer plan step 4, owner: quality over cost): the total
// cost, can-I-afford-it and pros-and-cons rules (EMI_SECTION, ADVICE_SECTION, one WEB_SECTION line) add about 2,000
// characters to every prompt; measured 15,750 before and 17,765 after for the plain prompt, 21,503 for the longest.
// Raised from 19_000 on 13 Dec 2026 (ADR-247, AI first-time buyer plan step 3, prompt 2026-12-13.4, owner: quality over
// cost): the calm, caring advisor voice (acknowledge the need, say why each home fits and one thing to check, vary the
// openings, reassure a worried buyer) adds about 1,600 characters on top of step 4; measured 17,765 before and 19,347
// after for the plain prompt, and 23,085 for the longest against the old 21,800. The "may have changed since" lines
// left the tool descriptions, so the tool list (36,598, longest 39,288) stays under its ceilings.
const PROMPT_CHARACTER_CEILING = 21_000;
// How much longer the longest prompt may be, with every optional section on. Raised from 2,800 on 13 Dec 2026 (ADR-249,
// AI first-time buyer plan step 5a, owner: quality over cost): the buyer memory section, behind FLAG_AI_BUYER_MEMORY and
// only for a signed-in customer, adds the remembered needs and the rules for greeting back, forgetting and the memory
// tools; measured 23,085 before and 24,491 after, after steps 3 and 4 (ADR-247, ADR-248). The plain prompt is unchanged
// (19,347). On 14 Dec 2026 the match email lines (ADR-250, step 5b, behind FLAG_AI_MATCH_EMAILS) made it 24,767, still
// under; no raise was needed.
const LONGEST_PROMPT_EXTRA = 4_300;
// Raised from 25_000 on 23 Nov 2026 (ADR-176): the plain project enquiry is a fourteenth tool.
// Raised from 28_000 on 27 Nov 2026 (ADR-212, owner: quality over cost): research_builder is a sixteenth tool and
// the other tools keep their full descriptions; measured 29,417.
// Raised from 32_000 on 30 Nov 2026 (ADR-228, SAVED_AND_ENQUIRIES_PLAN.md PR 3): get_saved and save_listing are the
// eighteenth and nineteenth tools and carry the saved-list rules instead of the system prompt; measured 33,625.
// Raised from 35_000 on 13 Dec 2026 (ADR-216 amendment, AI first-time buyer plan step 2, owner: quality over cost): a
// search that found nothing now gives the real nearby areas and the other kinds, and search_properties and
// search_projects say how to offer them; measured 34,903 before and 35,372 after.
const TOOL_LIST_CHARACTER_CEILING = 37_000;
// The longest list a message can carry: the place-aware search (ADR-142, ADR-221) and nearby_places (ADR-222), both
// behind their flags. Measured 32,997 on 29 Nov 2026; first set here, about 6% above.
// Raised from 35_000 on 30 Nov 2026 with the two saved-list tools (ADR-228); measured 36,315.
// Raised from 38_000 on 13 Dec 2026 with the nearby areas and other kinds (ADR-216 amendment, owner: quality over
// cost); measured 37,593 before and 38,062 after.
// Raised from 40_000 on 13 Dec 2026 with the three buyer memory tools (ADR-249, owner: quality over cost), offered only
// to a signed-in customer who agreed while FLAG_AI_BUYER_MEMORY is on; measured 39,288 before and 41,512 after (the
// three tools are 2,224), after steps 3 and 4. The fixed tool list is unchanged (36,598).
const LONGEST_TOOL_LIST_CHARACTER_CEILING = 42_500;

const definitions = toolDefinitions(AI_CHAT_TOOLS);
const toolListCharacters = JSON.stringify(definitions).length;
const promptCharacters = buildSystemPrompt({ translate }).length;

describe("UT-ai-fixed-cost: what every model call carries", () => {
  it("serves the nineteen tools (area_rates since 29 Nov 2026, get_saved and save_listing since 30 Nov 2026), three of them the content tools", () => {
    expect(definitions).toHaveLength(19);
    for (const name of CONTENT_TOOL_NAMES) {
      expect(definitions.map((definition) => definition.name)).toContain(name);
    }
  });

  it("keeps the system prompt under its ceiling, with every optional section on", () => {
    const longest = buildSystemPrompt({
      translate,
      // The buyer memory section (ADR-249) with every need known and a new visit, and the match email lines (ADR-250)
      // at their longest: the emails off, and a press of "Yes, email me" with no confirmed email.
      buyerMemory: {
        memory: FULL_MEMORY,
        newVisit: true,
        translate,
        emails: { on: false, answered: "no_email" },
      },
      placeSearch: true,
      addInjectionReminder: true,
      pageContext: { home: "k3x9a2bd", project: "kadal-vista", compare: ["a1", "b2", "c3"] },
      // The Current search section (ADR-206) with a full home search and the most offers it keeps.
      requirements: {
        search: {
          tool: "search_properties",
          filters: {
            listingType: "sale",
            propertyTypes: ["apartment"],
            bhk: 3,
            minPrice: 5_000_000,
            maxPrice: 8_000_000,
            city: "Chennai",
            locality: "Velachery",
            keyword: "lake view",
            label: null,
            preferLocalities: ["Adyar", "Guindy"],
            preferAmenities: ["swimming pool", "gym", "power backup"],
            preferFurnishing: "semi",
            sort: null,
          },
          shown: Array.from({ length: 24 }, (_, index) => `home${index}`),
          total: 120,
          place: false,
        },
        seen: [],
        offered: Array.from({ length: 10 }, (_, index) => `home:k3x9a2b${index}`),
      },
    });
    expect(promptCharacters).toBeLessThan(PROMPT_CHARACTER_CEILING);
    expect(longest.length).toBeLessThan(PROMPT_CHARACTER_CEILING + LONGEST_PROMPT_EXTRA);
  });

  it("adds the three buyer memory tools (ADR-249) only beside the fixed list, never in it", () => {
    expect(MEMORY_TOOLS.map((tool) => tool.name)).toEqual([
      "note_not_for_me",
      "note_buyer_need",
      "forget_me",
    ]);
    for (const tool of MEMORY_TOOLS) {
      expect(definitions.map((definition) => definition.name)).not.toContain(tool.name);
    }
  });

  it("keeps the tool list under its ceiling", () => {
    expect(toolListCharacters).toBeLessThan(TOOL_LIST_CHARACTER_CEILING);
  });

  it("keeps the longest tool list under the ceiling too: places, what is near a listing and the memory tools (ADR-221, ADR-222, ADR-249)", async () => {
    const { createAiChatTools } = await import("@/features/ai-chat/tools/registry");
    const longest = [
      ...createAiChatTools(async () => ({ status: "not_found" }), {
        homePoint: async () => null,
        projectPoint: async () => null,
        lookup: async () => ({ status: "unavailable" }),
      }),
      // The three buyer memory tools (ADR-249), for a signed-in customer who agreed.
      ...MEMORY_TOOLS,
    ];
    expect(longest.map((tool) => tool.name)).toContain("nearby_places");
    expect(JSON.stringify(toolDefinitions(longest)).length).toBeLessThan(
      LONGEST_TOOL_LIST_CHARACTER_CEILING,
    );
  });

  it("keeps the three content tools a minor part of the tool list", () => {
    const contentCharacters = JSON.stringify(
      definitions.filter((definition) => CONTENT_TOOL_NAMES.includes(definition.name)),
    ).length;
    expect(contentCharacters).toBeLessThan(toolListCharacters / 2);
  });
});

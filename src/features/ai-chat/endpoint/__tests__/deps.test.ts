import { beforeEach, describe, expect, it, vi } from "vitest";

// UT-ai-endpoint-deps (ADR-142): `createChatDeps` serves the place-aware search tool and the place rules only when BOTH
// `FLAG_AI_SEARCH` and `FLAG_AI_PLACE_SEARCH` are on. With the place flag off, or with the chat itself off, the tool
// is the one that has always existed and the lookup is never made. Everything the real deps reach is a stand-in.

const envFake = {
  FLAG_AI_SEARCH: true,
  FLAG_AI_PLACE_SEARCH: true,
  FLAG_AI_WEB_SEARCH: true,
  FLAG_AI_NEARBY_PLACES: false,
  FLAG_BUYER_INTEREST: false,
  FLAG_AI_BUYER_MEMORY: false,
  AI_PROVIDER: "openai",
};
const createRealPlaceLookup = vi.fn();
const chooseWebSearch = vi.fn();

vi.mock("next/server", () => ({ after: (work: unknown) => void work }));
vi.mock("@/features/site", () => ({
  getFeatureFlags: () => ({ aiSearch: envFake.FLAG_AI_SEARCH }),
}));
vi.mock("@/server/env", () => ({ env: envFake }));
// The reply-button call builds its one tool through `createAiToolDefinition`; the stand-in keeps the definition as given.
vi.mock("@/server/ai", () => ({
  chooseAiProvider: vi.fn(),
  chooseWebSearch,
  createAiToolDefinition: (definition: unknown) => definition,
}));
vi.mock("@/server/audit/ai-usage", () => ({ writeAiUsage: vi.fn() }));
vi.mock("@/server/audit/buyer-interest", () => ({ writeBuyerInterest: vi.fn() }));
vi.mock("@/server/audit/web-answers", () => ({
  SERVER_WEB_ANSWER_STORE: { find: vi.fn(), markUsed: vi.fn(), save: vi.fn() },
}));
vi.mock("@/server/auth/get-session-view", () => ({ getSessionView: vi.fn() }));
vi.mock("@/server/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/server/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/server/rate-limit/rate-limit", () => ({
  enforceAiChatRateLimits: vi.fn(),
  requestVisitorHash: vi.fn(),
}));
vi.mock("../../context/reads", () => ({ realContextReads: {} }));
vi.mock("../../confirm/build-card", () => ({
  buildConfirmCard: vi.fn(),
  realConfirmCardDeps: vi.fn(),
}));
vi.mock("../../real-place-lookup", () => ({ createRealPlaceLookup, lookUpNearby: vi.fn() }));
vi.mock("../../listing-points", () => ({ getHomePoint: vi.fn(), getProjectPoint: vi.fn() }));
// The buyer memory (ADR-249): its store reads the customer's own row and its reads the saved list; stand-ins here.
vi.mock("../../buyer-memory/store", () => ({ buyerMemoryStore: vi.fn() }));
vi.mock("@/features/projects", () => ({ isProjectSlug: vi.fn() }));
vi.mock("../../buyer-memory/reads", () => ({
  REAL_LEARN_READS: { savedKeys: vi.fn(), kindsOf: vi.fn() },
}));
// The tools themselves are not under test: the registry is a stand-in whose search tool takes a place only when it is
// given a lookup, as the real one does (the registry tests hold the real one to that).
vi.mock("../../tools/registry", async () => {
  const { z: schema } = await import("zod");
  return {
    createAiChatTools: (placeLookup?: unknown, nearby?: unknown) => [
      ...(nearby === undefined ? [] : [{ name: "nearby_places", input: schema.object({}) }]),
      {
        name: "search_properties",
        input:
          placeLookup === undefined
            ? schema.object({ locality: schema.string().nullable() })
            : schema.object({
                locality: schema.string().nullable(),
                place: schema.string().nullable(),
                radiusKm: schema.int().nullable(),
              }),
      },
    ],
  };
});

const lookup = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  createRealPlaceLookup.mockReturnValue(lookup);
  chooseWebSearch.mockReturnValue(null);
  envFake.FLAG_AI_WEB_SEARCH = true;
  envFake.FLAG_AI_SEARCH = true;
  envFake.FLAG_AI_PLACE_SEARCH = true;
  envFake.FLAG_AI_NEARBY_PLACES = false;
  envFake.FLAG_BUYER_INTEREST = false;
  envFake.FLAG_AI_BUYER_MEMORY = false;
});

async function searchToolFields(): Promise<{ fields: string[]; placeSearch: boolean | undefined }> {
  const { createChatDeps } = await import("../deps");
  const deps = createChatDeps();
  const search = deps.tools.find((tool) => tool.name === "search_properties");
  const shape = (search?.input as { shape?: Record<string, unknown> } | undefined)?.shape ?? {};
  return { fields: Object.keys(shape), placeSearch: deps.placeSearch };
}

describe("UT-ai-endpoint-deps: which search tool is served", () => {
  it("serves the place-aware tool and the place rules when both flags are on, with the real lookup", async () => {
    const served = await searchToolFields();
    expect(served.fields).toEqual(expect.arrayContaining(["place", "radiusKm"]));
    expect(served.placeSearch).toBe(true);
    expect(createRealPlaceLookup).toHaveBeenCalledTimes(1);
  });

  it("serves the tool that has always existed, and no place rules, when the place flag is off", async () => {
    envFake.FLAG_AI_PLACE_SEARCH = false;
    const served = await searchToolFields();
    expect(served.fields).not.toContain("place");
    expect(served.fields).not.toContain("radiusKm");
    expect(served.placeSearch).toBeUndefined();
    expect(createRealPlaceLookup).not.toHaveBeenCalled();
  });

  it("serves it too when the place flag is on but the chat flag is off", async () => {
    envFake.FLAG_AI_SEARCH = false;
    const served = await searchToolFields();
    expect(served.fields).not.toContain("place");
    expect(served.placeSearch).toBeUndefined();
    expect(createRealPlaceLookup).not.toHaveBeenCalled();
  });

  it("makes a new lookup for each request, so the lookup's memory is one message long", async () => {
    const { createChatDeps } = await import("../deps");
    createChatDeps();
    createChatDeps();
    expect(createRealPlaceLookup).toHaveBeenCalledTimes(2);
  });
});

// UT-ai-endpoint-deps-web (ADR-218): the web search is served only while FLAG_AI_WEB_SEARCH is on and the provider has
// one (OpenAI), apart from the fixed tools; nothing is read from the database to know.
describe("UT-ai-endpoint-deps-web: the web search", () => {
  it("is absent when the provider has no web search", async () => {
    const { createChatDeps } = await import("../deps");
    expect(createChatDeps().webSearch).toBeUndefined();
    expect(chooseWebSearch).toHaveBeenCalledWith("openai");
  });

  it("serves search_web apart from the fixed tools while the flag is on", async () => {
    chooseWebSearch.mockReturnValue({ search: vi.fn() });
    const { createChatDeps } = await import("../deps");
    const deps = createChatDeps();
    expect(deps.webSearch?.tool.name).toBe("search_web");
    expect(deps.tools.map((tool) => tool.name)).not.toContain("search_web");
  });

  it("is absent, and the provider is not even asked, while FLAG_AI_WEB_SEARCH is off", async () => {
    envFake.FLAG_AI_WEB_SEARCH = false;
    chooseWebSearch.mockReturnValue({ search: vi.fn() });
    const { createChatDeps } = await import("../deps");
    expect(createChatDeps().webSearch).toBeUndefined();
    expect(chooseWebSearch).not.toHaveBeenCalled();
  });
});

describe("UT-ai-endpoint-deps: what is near a listing (ADR-222)", () => {
  const served = async () => {
    const { createChatDeps } = await import("../deps");
    return createChatDeps().tools.map((tool) => tool.name);
  };

  it("serves nearby_places only while FLAG_AI_NEARBY_PLACES and the chat are both on", async () => {
    expect(await served()).not.toContain("nearby_places");
    envFake.FLAG_AI_NEARBY_PLACES = true;
    expect(await served()).toContain("nearby_places");
    envFake.FLAG_AI_SEARCH = false;
    expect(await served()).not.toContain("nearby_places");
  });
});

describe("UT-ai-endpoint-deps: the AI's suggested reply buttons (owner, 29 Nov 2026)", () => {
  it("are asked for in the real deps while the switch is on", async () => {
    const { createChatDeps } = await import("../deps");
    expect(createChatDeps().suggestReplies).toBeTypeOf("function");
  });

  it("hands the button call what the searches found listed (ADR-175 amendment, 13 Dec 2026)", async () => {
    const { createChatDeps } = await import("../deps");
    const calls: { messages: readonly { text?: string }[] }[] = [];
    const provider = {
      name: "fake",
      async *stream(call: { messages: readonly { text?: string }[] }) {
        calls.push(call);
        yield { type: "stop" as const, reason: "end" as const };
      },
    };
    await createChatDeps().suggestReplies?.(provider as never, {
      customerMessage: "plots in Nungambakkam",
      answer: "No plots are listed in Nungambakkam right now.",
      listed: "Searched homes: plot in Nungambakkam: 0 matched.\nListed: nothing.",
      signal: new AbortController().signal,
      most: 3,
    });
    expect(calls[0]?.messages[0]?.text).toContain(
      "What is listed:\nSearched homes: plot in Nungambakkam: 0 matched.",
    );
  });
});

// UT-buyer-interest-chat-unchanged, the real deps (ADR-226): FLAG_BUYER_INTEREST adds only the after-turn recorder. The
// tools and everything the system prompt is built from are the same with it on and off.
describe("UT-buyer-interest-chat-unchanged: the deps with the flag on and off", () => {
  it("serves the same tools and prompt inputs, and adds only the recorder", async () => {
    const { createChatDeps } = await import("../deps");
    const shape = (deps: ReturnType<typeof createChatDeps>) => ({
      tools: deps.tools.map((tool) => ({
        name: tool.name,
        fields: Object.keys((tool.input as { shape?: Record<string, unknown> }).shape ?? {}),
      })),
      placeSearch: deps.placeSearch,
      capacity: deps.capacity,
      webSearch: deps.webSearch?.tool.name,
    });
    envFake.FLAG_BUYER_INTEREST = false;
    const off = createChatDeps();
    envFake.FLAG_BUYER_INTEREST = true;
    const on = createChatDeps();
    expect(shape(on)).toEqual(shape(off));
    expect(off.recordInterest).toBeUndefined();
    expect(on.recordInterest).toBeTypeOf("function");
  });
});

// UT-ai-buyer-memory-flag, the real deps (ADR-249): FLAG_AI_BUYER_MEMORY adds only the buyer memory (its store, its three
// tools, offered per message to a customer who agreed, and its reads). The fixed tools and everything the system prompt
// is built from are the same with it on and off, so with it off the chat is exactly as before.
describe("UT-ai-buyer-memory-flag: the deps with the flag on and off", () => {
  it("adds only the buyer memory, with its three tools, and leaves the fixed tools as they are", async () => {
    const { createChatDeps } = await import("../deps");
    const shape = (deps: ReturnType<typeof createChatDeps>) => ({
      tools: deps.tools.map((tool) => tool.name),
      placeSearch: deps.placeSearch,
      capacity: deps.capacity,
      webSearch: deps.webSearch?.tool.name,
    });
    envFake.FLAG_AI_BUYER_MEMORY = false;
    const off = createChatDeps();
    envFake.FLAG_AI_BUYER_MEMORY = true;
    const on = createChatDeps();
    expect(shape(on)).toEqual(shape(off));
    expect(off.buyerMemory).toBeUndefined();
    expect(on.buyerMemory?.tools.map((tool) => tool.name)).toEqual([
      "note_not_for_me",
      "note_buyer_need",
      "forget_me",
    ]);
    expect(on.buyerMemory?.store).toBeTypeOf("function");
  });
});

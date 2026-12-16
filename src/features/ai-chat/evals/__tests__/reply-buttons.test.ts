import { describe, expect, it, vi } from "vitest";
import { toolCallTurn } from "@/server/ai";
import type { ChatStreamEvent } from "../../endpoint/events";
import type { ChatDeps } from "../../endpoint/types";

// UT-ai-eval-reply-buttons (ADR-175 amendment, 13 Dec 2026; AI first-time buyer plan step 1): the owner's report, played
// through the real endpoint, the real home search over the made-up eval world and the real reply-button call with a
// scripted model. "Plots in Nungambakkam" finds none there, and no reply button may offer plots in an area that has
// none listed, even when the answer or the button model names one. The world has plots in Tambaram and Guduvanchery,
// and (ADR-216 amendment, step 2) in Nanganallur and Pallikaranai, the two within 15 km of Nungambakkam, which the
// search now gives as nearby areas, for a guest too. Every home and word is made up.

vi.mock(import("@/server/logger"), async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, logger: actual.createLogger({}, { level: "error", write: () => undefined }) };
});
vi.mock("@/features/search", async () => (await import("./world-modules")).searchModule());
vi.mock("@/features/saved", () => ({
  savedRefs: vi.fn(async () => []),
  saveHome: vi.fn(),
  saveProject: vi.fn(),
  unsaveHome: vi.fn(),
  unsaveProject: vi.fn(),
  savedStore: vi.fn(),
  savedProjectStore: vi.fn(),
}));
vi.mock("@/features/property", async () => (await import("./world-modules")).propertyModule());
vi.mock("@/features/compare", async () => (await import("./world-modules")).compareModule());
vi.mock("@/features/projects", async () => (await import("./world-modules")).projectsModule());
vi.mock("../../queries", async () => (await import("./world-modules")).queriesModule());
vi.mock(import("../../ranking/reads.server"), async (importOriginal) =>
  (await import("./world-modules")).rankingReadsModule(await importOriginal()),
);
vi.mock("@/features/blog", async () => (await import("./world-modules")).blogModule());
vi.mock("@/features/faq", async () => (await import("./world-modules")).faqModule());
vi.mock("@/features/careers", async () => (await import("./world-modules")).careersModule());
vi.mock("@/features/site", async () => (await import("./world-modules")).siteModule());
vi.mock("@/features/builder-research", async () =>
  (await import("./world-modules")).builderResearchModule(),
);
vi.mock("@/server/auth/get-session-view", async () =>
  (await import("./world-modules")).sessionModule(),
);
vi.mock("@/server/env", () => ({
  env: { RATE_LIMIT_HMAC_SECRET: "a-made-up-secret-of-thirty-two-chars!" },
}));

const { createFakeAiProvider } = await import("@/server/ai");
const { AI_CHAT_TOOLS } = await import("../../tools/registry");
const { handleAiChat } = await import("../../endpoint/handler");
const { suggestReplies } = await import("../../endpoint/suggestions");
const { compileScript } = await import("../script");
const { CUSTOMER_SESSION, resetWorld } = await import("../world");
const { TOOL_CONTEXT } = await import("../../tools/__tests__/fixtures");

const ORIGIN = "http://localhost:3000";
/** The areas of the world with no plot listed. A button must never offer plots there. */
const NO_PLOTS = ["nungambakkam", "adyar", "velachery", "porur", "anna nagar"];

/** Plays a scripted conversation and gives the reply buttons shown and what the button call was given. */
async function play(options: {
  readonly signedIn: boolean;
  readonly script: Parameters<typeof compileScript>[0];
  readonly buttons: readonly string[];
}) {
  const session = options.signedIn ? CUSTOMER_SESSION : null;
  resetWorld({ session });
  const provider = createFakeAiProvider([
    ...compileScript(options.script, AI_CHAT_TOOLS),
    toolCallTurn([
      { id: "buttons", name: "suggest_replies", input: { suggestions: options.buttons } },
    ]),
  ]);
  const listedGiven: (string | null)[] = [];
  const deps: ChatDeps = {
    isEnabled: () => true,
    getSession: async () => session,
    enforceLimits: async () => undefined,
    createProvider: () => provider,
    tools: AI_CHAT_TOOLS,
    translate: TOOL_CONTEXT.translate,
    recordUsage: async () => undefined,
    timing: { timeLimitMs: 10_000, hardStopMs: 20_000 },
    suggestReplies: (asked, question) => {
      listedGiven.push(question.listed);
      return suggestReplies({ provider: asked, ...question });
    },
  };
  const response = await handleAiChat(
    new Request(`${ORIGIN}/api/ai/chat`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, host: "localhost:3000" },
      body: JSON.stringify({ messages: [{ role: "user", text: "plots in Nungambakkam" }] }),
    }),
    deps,
  );
  const events = (await response.text())
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as ChatStreamEvent);
  const replies = events.flatMap((event) =>
    event.type === "replies" ? event.items.map((item) => item.text) : [],
  );
  return { replies, listed: listedGiven[0] ?? null };
}

/** Whether a button offers plots (or land) in an area that has none. */
const offersEmptyArea = (text: string) =>
  /\b(plot|plots|land)\b/iu.test(text) &&
  NO_PLOTS.some((area) => text.toLowerCase().includes(area));

const PLOTS_IN_NUNGAMBAKKAM = {
  name: "search_properties",
  input: { listingType: "sale", propertyTypes: ["plot"], locality: "Nungambakkam" },
};

describe("UT-ai-eval-reply-buttons: plots in Nungambakkam, where none are listed", () => {
  it("a guest whose search found nothing gets buttons only for the nearby areas it gives, even when the answer named others", async () => {
    const { replies, listed } = await play({
      signedIn: false,
      script: [
        { calls: [PLOTS_IN_NUNGAMBAKKAM] },
        {
          text: "I couldn't find any plots listed in Nungambakkam right now. You could try Adyar or Porur.",
        },
      ],
      buttons: [
        "Plots in Adyar?",
        "plots in porur under ___",
        "Show plots in Nanganallur",
        "What budget should I plan for?",
      ],
    });
    expect(listed).toContain("Searched homes: plot in Nungambakkam: 0 matched.");
    expect(listed).toContain("plot in Nanganallur");
    expect(listed).toContain("plot in Pallikaranai");
    expect(replies.filter(offersEmptyArea)).toEqual([]);
    expect(replies).toEqual(
      expect.arrayContaining(["Show plots in Nanganallur", "What budget should I plan for?"]),
    );
  });

  it("a customer whose second search found plots elsewhere gets buttons only for the areas with plots", async () => {
    const { replies, listed } = await play({
      signedIn: true,
      script: [
        {
          calls: [
            PLOTS_IN_NUNGAMBAKKAM,
            { name: "search_properties", input: { listingType: "sale", propertyTypes: ["plot"] } },
          ],
        },
        {
          text: "No plots are listed in Nungambakkam right now, and none in Adyar. I did find plots in Tambaram and Guduvanchery.",
        },
      ],
      buttons: [
        "Plots in Adyar?",
        "Show plots in Nungambakkam under ___",
        "Tell me about the Tambaram plot",
        "Plots in Guduvanchery under ___",
      ],
    });
    expect(listed).toContain("plot in Tambaram");
    expect(listed).toContain("plot in Guduvanchery");
    expect(replies.filter(offersEmptyArea)).toEqual([]);
    expect(replies).toEqual(
      expect.arrayContaining([
        "Tell me about the Tambaram plot",
        "Plots in Guduvanchery under ___",
      ]),
    );
  });
});

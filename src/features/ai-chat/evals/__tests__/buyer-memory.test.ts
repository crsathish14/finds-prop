import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatStreamEvent } from "../../endpoint/events";
import type { ChatDeps } from "../../endpoint/types";
import type { BuyerMemory, BuyerMemoryUpdate } from "../../buyer-memory/needs";
import type { BuyerMemoryStore } from "../../buyer-memory/store";

// UT-ai-eval-buyer-memory (ADR-249, AI first-time buyer plan step 5a): the buyer memory, played through the real
// endpoint, the real searches over the made-up eval world and a scripted model, with an in-memory store that keeps the
// database's rules (consent first, a "No, thanks" kept as a decline only, forget deletes the row). It checks the
// owner's cases: the question is asked once, after a search, with the approved words and the two buttons; "No, thanks"
// is not asked again; a buyer who agreed is welcomed back in the next chat; "forget it" deletes everything and shows
// the fixed line; income is never kept. Guests and the flag off see none of it. Every home and word is made up.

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
const { createBuyerMemoryTools } = await import("../../buyer-memory/tools");
const { NO_NEEDS, newestFirst } = await import("../../buyer-memory/needs");
const { compileScript } = await import("../script");
const { CUSTOMER_SESSION, resetWorld } = await import("../world");
const { TOOL_CONTEXT } = await import("../../tools/__tests__/fixtures");
const messages = (await import("@/i18n/messages/en.json")).default;

const ORIGIN = "http://localhost:3000";
const ASK = "ai.memory.ask";
const FORGOTTEN = "ai.memory.forgotten";

/** The customer's row, kept in memory with the database's rules (`customer_search_needs`). */
function createMemoryRow() {
  let row: BuyerMemory | null = null;
  const learned: BuyerMemoryUpdate[] = [];
  const store: BuyerMemoryStore = {
    read: async () => row,
    answer: async (remember) => {
      const now = new Date().toISOString();
      row = remember
        ? { ...(row ?? emptyRow()), consentedAt: row?.consentedAt ?? now, declinedAt: null }
        : { ...emptyRow(), declinedAt: now };
    },
    learn: async (update) => {
      if (row?.consentedAt === null || row === null) return false;
      learned.push(update);
      row = {
        ...row,
        needs: { ...row.needs, ...update.needs },
        liked: newestFirst(update.liked ?? [], row.liked),
        likedKinds: [...new Set([...(update.likedKinds ?? []), ...row.likedKinds])],
        skipped: newestFirst(update.skipped ?? [], row.skipped),
      };
      return true;
    },
    forget: async () => {
      const had = row !== null;
      row = null;
      return had;
    },
  };
  return {
    store,
    learned,
    get row() {
      return row;
    },
    set row(next: BuyerMemory | null) {
      row = next;
    },
  };
}

function emptyRow(): BuyerMemory {
  return {
    needs: NO_NEEDS,
    liked: [],
    likedKinds: [],
    skipped: [],
    consentedAt: null,
    declinedAt: null,
  };
}

type Row = ReturnType<typeof createMemoryRow>;

/** Plays one message and gives the events, the prompt the model was given and the tools it was offered. */
async function play(options: {
  readonly signedIn?: boolean;
  readonly flagOn?: boolean;
  readonly memory: Row;
  readonly script: Parameters<typeof compileScript>[0];
  readonly text?: string;
  readonly history?: readonly { readonly role: "user" | "assistant"; readonly text: string }[];
  readonly state?: string;
  readonly press?: "yes" | "no";
}) {
  const session = (options.signedIn ?? true) ? CUSTOMER_SESSION : null;
  resetWorld({ session });
  const memoryTools = createBuyerMemoryTools(async () => options.memory.store);
  const provider = createFakeAiProvider(
    compileScript(options.script, [...AI_CHAT_TOOLS, ...memoryTools]),
  );
  const deps: ChatDeps = {
    isEnabled: () => true,
    getSession: async () => session,
    enforceLimits: async () => undefined,
    createProvider: () => provider,
    tools: AI_CHAT_TOOLS,
    translate: TOOL_CONTEXT.translate,
    recordUsage: async () => undefined,
    timing: { timeLimitMs: 10_000, hardStopMs: 20_000 },
    ...((options.flagOn ?? true)
      ? {
          buyerMemory: {
            store: async () => options.memory.store,
            tools: memoryTools,
            reads: { savedKeys: async () => [], kindsOf: async () => [] },
          },
        }
      : {}),
  };
  const response = await handleAiChat(
    new Request(`${ORIGIN}/api/ai/chat`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, host: "localhost:3000" },
      body: JSON.stringify({
        messages: [
          ...(options.history ?? []),
          { role: "user", text: options.text ?? "2 BHK flats in Adyar to buy" },
        ],
        ...(options.state === undefined ? {} : { state: options.state }),
        ...(options.press === undefined ? {} : { memory: options.press }),
      }),
    }),
    deps,
  );
  const events = (await response.text())
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as ChatStreamEvent);
  const notices = events.flatMap((event) => (event.type === "notice" ? [event] : []));
  const replies = events.flatMap((event) => (event.type === "replies" ? event.items : []));
  const state = events.flatMap((event) => (event.type === "state" ? [event.token] : [])).at(-1);
  return {
    asked: notices.some((notice) => notice.key === ASK),
    forgotten: notices.some((notice) => notice.key === FORGOTTEN),
    notices,
    replies,
    state,
    system: provider.calls[0]?.system ?? "",
    toolNames: (provider.calls[0]?.tools ?? []).map((tool) => tool.name),
  };
}

const SEARCH_ADYAR = {
  name: "search_properties",
  input: { listingType: "sale", propertyTypes: ["apartment"], bhk: 2, locality: "Adyar" },
};
const SEARCH_THEN_ANSWER = [
  { calls: [SEARCH_ADYAR] },
  { text: "Here are the 2 BHK flats listed in Adyar." },
];

describe("UT-ai-eval-buyer-memory: remembering a signed-in buyer, with consent (ADR-249)", () => {
  let memory: Row;
  beforeEach(() => {
    memory = createMemoryRow();
  });

  it("asks once, after the first search, with the approved words and the two approved buttons", async () => {
    const first = await play({ memory, script: SEARCH_THEN_ANSWER });
    expect(first.asked).toBe(true);
    expect(first.notices.find((notice) => notice.key === ASK)?.text).toBe(
      "Shall I remember what you're looking for, so next time we can carry on from here? You can ask me to forget it any time.",
    );
    expect(first.replies.map((reply) => reply.text)).toEqual(["Yes, remember", "No, thanks"]);
    expect(first.replies.map((reply) => reply.text)).toEqual([
      messages.ai.replies.rememberYes,
      messages.ai.replies.rememberNo,
    ]);
    // The model never asks it, and never offers the memory tools before a yes.
    expect(first.system).toContain("Never ask it yourself");
    expect(first.toolNames).not.toContain("forget_me");
    expect(memory.row).toBeNull();

    const second = await play({
      memory,
      script: SEARCH_THEN_ANSWER,
      text: "and 3 BHK?",
      history: [
        { role: "user", text: "2 BHK flats in Adyar to buy" },
        { role: "assistant", text: "Here are the 2 BHK flats listed in Adyar." },
      ],
      ...(first.state === undefined ? {} : { state: first.state }),
    });
    expect(second.asked).toBe(false);
  });

  it("does not ask before any search", async () => {
    const result = await play({
      memory,
      text: "what is a sale deed?",
      script: [{ text: "A sale deed is the document that transfers a home to the buyer." }],
    });
    expect(result.asked).toBe(false);
  });

  it("a No, thanks is kept as a decline only and the question is not asked again", async () => {
    const pressed = await play({
      memory,
      press: "no",
      text: "No, thanks",
      script: [{ text: "No problem. Shall I show more flats in Adyar?" }],
    });
    expect(pressed.asked).toBe(false);
    expect(pressed.system).toContain("No, thanks");
    expect(memory.row?.consentedAt).toBeNull();
    expect(memory.row?.declinedAt).not.toBeNull();
    expect(memory.row?.needs).toEqual(NO_NEEDS);

    const later = await play({ memory, script: SEARCH_THEN_ANSWER });
    expect(later.asked).toBe(false);
    expect(memory.learned).toEqual([]);
  });

  it("a Yes keeps the needs of the search and welcomes the buyer back in the next chat", async () => {
    await play({
      memory,
      press: "yes",
      text: "Yes, remember",
      script: SEARCH_THEN_ANSWER,
    });
    expect(memory.row?.consentedAt).not.toBeNull();
    expect(memory.row?.needs).toMatchObject({
      areas: ["Adyar"],
      kinds: ["apartment"],
      bedrooms: 2,
      deal: "sale",
    });

    const back = await play({
      memory,
      text: "hi",
      script: [{ text: "Welcome back! Shall I show what is new in Adyar?" }],
    });
    expect(back.asked).toBe(false);
    expect(back.system).toContain("What you know about this buyer");
    expect(back.system).toContain("Adyar");
    expect(back.system).toContain("welcome them back");
    expect(back.toolNames).toEqual(
      expect.arrayContaining(["note_not_for_me", "note_buyer_need", "forget_me"]),
    );
  });

  it("forget it deletes everything and shows the fixed line", async () => {
    memory.row = {
      ...emptyRow(),
      needs: { ...NO_NEEDS, areas: ["Adyar"], bedrooms: 2 },
      consentedAt: "2026-12-01T10:00:00.000Z",
    };
    const result = await play({
      memory,
      text: "please forget what I was looking for",
      script: [
        { calls: [{ name: "forget_me", input: { what: "everything" } }] },
        { text: "Done. What would you like to look for now?" },
      ],
    });
    expect(memory.row).toBeNull();
    expect(result.forgotten).toBe(true);
    expect(result.notices.find((notice) => notice.key === FORGOTTEN)?.text).toBe(
      "I've forgotten what you were looking for.",
    );
    expect(memory.learned).toEqual([]);
  });

  it("never keeps income: a note about pay is refused and nothing of it is stored", async () => {
    memory.row = { ...emptyRow(), consentedAt: "2026-12-01T10:00:00.000Z" };
    await play({
      memory,
      text: "my salary is 90,000 a month, family of four",
      script: [
        {
          calls: [
            {
              name: "note_buyer_need",
              input: { moveIn: null, note: "salary 90000 a month, family of four" },
            },
          ],
        },
        { calls: [{ name: "note_buyer_need", input: { moveIn: null, note: "income 1 lakh" } }] },
        { text: "Thanks. Which area would you like?" },
      ],
    });
    const kept = JSON.stringify(memory.row);
    expect(kept).not.toMatch(/salary|income|lakh|90000|90,000/iu);
    expect(memory.row?.needs.note).toBeNull();
  });

  it("a guest and the flag off see no question, no memory section and no memory tools", async () => {
    const guest = await play({ memory, signedIn: false, script: SEARCH_THEN_ANSWER });
    expect(guest.asked).toBe(false);
    expect(guest.system).not.toContain("this buyer");
    expect(guest.toolNames).not.toContain("forget_me");

    const off = await play({ memory, flagOn: false, script: SEARCH_THEN_ANSWER });
    expect(off.asked).toBe(false);
    expect(off.system).not.toContain("this buyer");
    expect(memory.row).toBeNull();
  });
});

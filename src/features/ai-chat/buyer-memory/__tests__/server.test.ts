import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { BuyerMemory, BuyerMemoryUpdate } from "../needs";
import type { BuyerMemoryStore } from "../store";

// UT-ai-buyer-memory-tools, UT-ai-buyer-memory-store and UT-ai-buyer-memory-learn (ADR-249): the three memory tools,
// the row as the store reads and writes it, and what one message teaches the memory. Every home and word is made up.

vi.mock("@/server/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));
vi.mock("@/server/supabase/server", () => ({ createServerSupabase: vi.fn() }));
vi.mock("@/features/projects", async () => ({
  isProjectSlug: (await import("@/features/projects/address")).isProjectSlug,
}));

const { createBuyerMemoryTools, BUYER_MEMORY_TOOL_NAMES } = await import("../tools");
const { learnArguments, memoryFromRow } = await import("../store");
const { learnAfterTurn, likedThisTurn, updateFromTurn } = await import("../learn");
const { NO_NEEDS } = await import("../needs");
const { ToolRefusal } = await import("../../tools/types");
const { TOOL_CONTEXT } = await import("../../tools/__tests__/fixtures");

const AGREED: BuyerMemory = {
  needs: NO_NEEDS,
  liked: ["home:k3x9a2bd"],
  likedKinds: [],
  skipped: [],
  consentedAt: "2026-12-01T10:00:00.000Z",
  declinedAt: null,
};

function fakeStore(kept = true) {
  const learned: BuyerMemoryUpdate[] = [];
  let forgotten = 0;
  const store: BuyerMemoryStore = {
    read: async () => AGREED,
    answer: async () => undefined,
    learn: async (update) => {
      learned.push(update);
      return kept;
    },
    forget: async () => {
      forgotten += 1;
      return true;
    },
  };
  return { store, learned, forgotten: () => forgotten };
}

function toolsOf(store: BuyerMemoryStore) {
  const tools = createBuyerMemoryTools(async () => store);
  const byName = (name: string) => {
    const tool = tools.find((each) => each.name === name);
    if (tool === undefined) throw new Error(`no tool ${name}`);
    return tool;
  };
  return { tools, byName };
}

const SHOWN = { ...TOOL_CONTEXT, shown: (key: string) => key === "home:m4y8b3ce" };

async function refusalOf(run: Promise<unknown>) {
  try {
    await run;
  } catch (error) {
    if (error instanceof ToolRefusal) return error.code;
    throw error;
  }
  return null;
}

describe("UT-ai-buyer-memory-tools: the three memory tools", () => {
  it("are three write tools whose inputs name no person", () => {
    const { tools } = toolsOf(fakeStore().store);
    expect(tools.map((tool) => tool.name)).toEqual([...BUYER_MEMORY_TOOL_NAMES]);
    for (const tool of tools) {
      expect(tool.kind).toBe("write");
      const fields = Object.keys(z.toJSONSchema(tool.input).properties ?? {});
      expect(fields.length).toBeGreaterThan(0);
      expect(fields.some((field) => /user|phone|email|income|salary|name/iu.test(field))).toBe(
        false,
      );
    }
  });

  it("note_not_for_me keeps a home shown in this chat on the skipped list", async () => {
    const memory = fakeStore();
    const tool = toolsOf(memory.store).byName("note_not_for_me");
    await tool.run({ homeId: "m4y8b3ce", slug: null }, SHOWN);
    expect(memory.learned).toEqual([{ skipped: ["home:m4y8b3ce"] }]);
  });

  it("note_not_for_me refuses one not shown, two at once, a guest and a buyer who did not agree", async () => {
    const tool = toolsOf(fakeStore().store).byName("note_not_for_me");
    expect(await refusalOf(tool.run({ homeId: "n5z7c4dh", slug: null }, SHOWN))).toBe("not_shown");
    expect(await refusalOf(tool.run({ homeId: "m4y8b3ce", slug: "kadal-vista" }, SHOWN))).toBe(
      "invalid_input",
    );
    expect(
      await refusalOf(tool.run({ homeId: "m4y8b3ce", slug: null }, { ...SHOWN, signedIn: false })),
    ).toBe("sign_in_required");
    const notAgreed = toolsOf(fakeStore(false).store).byName("note_not_for_me");
    expect(await refusalOf(notAgreed.run({ homeId: "m4y8b3ce", slug: null }, SHOWN))).toBe(
      "not_available",
    );
  });

  it("note_buyer_need keeps a move-in time and a safe note, and refuses pay or a contact", async () => {
    const memory = fakeStore();
    const tool = toolsOf(memory.store).byName("note_buyer_need");
    await tool.run({ moveIn: "within_6_months", note: "family of four" }, TOOL_CONTEXT);
    expect(memory.learned).toEqual([
      { needs: { moveIn: "within_6_months", note: "family of four" } },
    ]);
    for (const note of ["salary 90k", "income 1 lakh", "98765 43210", "me@example.com"]) {
      expect(await refusalOf(tool.run({ moveIn: null, note }, TOOL_CONTEXT))).toBe("invalid_input");
    }
    expect(await refusalOf(tool.run({ moveIn: null, note: null }, TOOL_CONTEXT))).toBe(
      "invalid_input",
    );
    expect(memory.learned).toHaveLength(1);
  });

  it("forget_me deletes the row", async () => {
    const memory = fakeStore();
    const tool = toolsOf(memory.store).byName("forget_me");
    const result = await tool.run({ what: "everything" }, TOOL_CONTEXT);
    expect(result.output).toEqual({ status: "forgotten" });
    expect(memory.forgotten()).toBe(1);
  });
});

describe("UT-ai-buyer-memory-store: the row", () => {
  it("reads a row and drops values the database would never hold", () => {
    const memory = memoryFromRow({
      areas: ["Adyar"],
      city: "Chennai",
      kinds: ["apartment", "castle"],
      bedrooms: 2,
      budget_min: null,
      budget_max: 8_000_000,
      deal: "sale",
      status: "built_on_mars",
      move_in: "now",
      note: null,
      liked: ["home:k3x9a2bd"],
      liked_kinds: ["villa"],
      skipped: [],
      consented_at: "2026-12-01T10:00:00.000Z",
      declined_at: null,
    });
    expect(memory?.needs).toMatchObject({
      areas: ["Adyar"],
      kinds: ["apartment"],
      status: null,
      moveIn: "now",
    });
    expect(memoryFromRow({ areas: "Adyar" })).toBeNull();
  });

  it("reads where the buyer stands on the match emails, off when the columns are absent (ADR-250)", () => {
    const base = {
      areas: [],
      city: null,
      kinds: [],
      bedrooms: null,
      budget_min: null,
      budget_max: null,
      deal: null,
      status: null,
      move_in: null,
      note: null,
      liked: [],
      liked_kinds: [],
      skipped: [],
      consented_at: "2026-12-01T10:00:00.000Z",
      declined_at: null,
    };
    expect(memoryFromRow(base)?.emails).toEqual({
      on: false,
      declinedAt: null,
      noEmailShown: false,
    });
    expect(
      memoryFromRow({
        ...base,
        email_matches: true,
        match_emails_declined_at: null,
      })?.emails,
    ).toEqual({ on: true, declinedAt: null, noEmailShown: false });
    expect(
      memoryFromRow({
        ...base,
        email_matches: false,
        match_emails_declined_at: "2026-12-10T10:00:00.000Z",
      })?.emails,
    ).toEqual({ on: false, declinedAt: "2026-12-10T10:00:00.000Z", noEmailShown: false });
    expect(
      memoryFromRow({ ...base, match_emails_no_email_shown_at: "2026-12-14T10:00:00.000Z" })?.emails
        ?.noEmailShown,
    ).toBe(true);
  });

  it("sends only what a message learned", () => {
    expect(learnArguments({})).toEqual({});
    expect(
      learnArguments({
        needs: { areas: ["Adyar"], bedrooms: 2, budgetMin: null, budgetMax: 8_000_000 },
        skipped: ["home:m4y8b3ce"],
        liked: [],
      }),
    ).toEqual({
      p_areas: ["Adyar"],
      p_bedrooms: 2,
      p_budget_max: 8_000_000,
      p_skipped: ["home:m4y8b3ce"],
    });
  });
});

describe("UT-ai-buyer-memory-learn: what one message teaches", () => {
  const reads = {
    savedKeys: async () => ["home:k3x9a2bd", "project:kadal-vista"],
    kindsOf: async (key: string) => (key === "project:kadal-vista" ? (["villa"] as const) : []),
  };
  const search = {
    tool: "search_properties" as const,
    filters: { listingType: "sale", bhk: 3, locality: "Velachery" },
    shown: [],
    total: 4,
    place: false,
  };

  it("counts a save as a like, never a card that was only shown", () => {
    expect(
      likedThisTurn({
        toolUses: [
          {
            tool: "search_properties",
            cards: [{ kind: "home", homeId: "n5z7c4dh", slug: "x" }],
            offer: null,
          },
          {
            tool: "save_listing",
            cards: [{ kind: "home", homeId: "m4y8b3ce", slug: "y" }],
            offer: null,
          },
        ],
        offers: [],
      }),
    ).toEqual(["home:m4y8b3ce"]);
  });

  it("learns the needs of the search, the new likes and their kinds", async () => {
    const update = await updateFromTurn({
      memory: AGREED,
      search,
      agent: { toolUses: [], offers: [] },
      reads,
    });
    expect(update).toEqual({
      needs: { areas: ["Velachery"], bedrooms: 3, deal: "sale" },
      liked: ["project:kadal-vista"],
      likedKinds: ["villa"],
    });
  });

  it("keeps nothing without consent or after forget it", async () => {
    const memory = fakeStore();
    await learnAfterTurn({
      store: memory.store,
      memory: { ...AGREED, consentedAt: null },
      search,
      agent: { toolUses: [], offers: [], toolsRan: [] },
      reads,
    });
    await learnAfterTurn({
      store: memory.store,
      memory: AGREED,
      search,
      agent: { toolUses: [], offers: [], toolsRan: ["forget_me"] },
      reads,
    });
    expect(memory.learned).toEqual([]);
  });
});

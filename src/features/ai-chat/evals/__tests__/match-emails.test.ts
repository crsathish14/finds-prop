import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatStreamEvent } from "../../endpoint/events";
import type { ChatDeps } from "../../endpoint/types";
import type { BuyerMemory } from "../../buyer-memory/needs";
import type { BuyerMemoryStore } from "../../buyer-memory/store";
import type { EmailsAnswerResult } from "../../match-emails/consent";
import type { MatchEmailsChatStore } from "../../match-emails/store";

// UT-ai-eval-match-emails (ADR-250, AI first-time buyer plan step 5b): the offer of daily match emails, played through
// the real endpoint, the real searches over the made-up eval world and a scripted model, with in-memory stores that keep
// the database's rules (`buyer_match_emails_answer`: memory consent first, a verified email to turn them on, a no kept
// as the day). It checks that the offer shows once per chat, after a search, only to a buyer who agreed to be
// remembered; that a buyer with no verified email is told to add one instead; that the press is recorded by the server
// and never by the model; and that a guest, a buyer who was not remembered and the switches off see none of it.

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
const { NO_NEEDS } = await import("../../buyer-memory/needs");
const { compileScript } = await import("../script");
const { CUSTOMER_SESSION, resetWorld } = await import("../world");
const { TOOL_CONTEXT } = await import("../../tools/__tests__/fixtures");
const messages = (await import("@/i18n/messages/en.json")).default;

const ORIGIN = "http://localhost:3000";
const OFFER = "ai.matchEmails.ask";
const NO_EMAIL = "ai.matchEmails.noEmail";
const MEMORY_ASK = "ai.memory.ask";

/** The buyer's row and account, kept in memory with the database's rules. */
function createWorld(start: { remembered: boolean; verifiedEmail: boolean }) {
  let row: BuyerMemory | null = start.remembered
    ? {
        needs: { ...NO_NEEDS, areas: ["Adyar"], deal: "sale" },
        liked: [],
        likedKinds: [],
        skipped: [],
        consentedAt: "2026-12-01T10:00:00.000Z",
        declinedAt: null,
        emails: { on: false, declinedAt: null, noEmailShown: false },
      }
    : null;
  const answers: boolean[] = [];
  let noEmailClaims = 0;
  const memoryStore: BuyerMemoryStore = {
    read: async () => row,
    answer: async () => undefined,
    learn: async () => row?.consentedAt !== null && row !== null,
    forget: async () => {
      const had = row !== null;
      row = null;
      return had;
    },
  };
  const emailsStore: MatchEmailsChatStore = {
    answer: async (on): Promise<EmailsAnswerResult> => {
      answers.push(on);
      if (row === null || row.consentedAt === null) return "not_remembered";
      if (on && !start.verifiedEmail) return "no_email";
      row = {
        ...row,
        emails: {
          on,
          declinedAt: on ? null : new Date().toISOString(),
          noEmailShown: row.emails?.noEmailShown ?? false,
        },
      };
      return on ? "on" : "off";
    },
    hasVerifiedEmail: async () => start.verifiedEmail,
    // As the database does: true only the first time, for a remembered buyer, and then kept on the row.
    claimNoEmailLine: async () => {
      noEmailClaims += 1;
      if (row === null || row.consentedAt === null || row.emails?.noEmailShown === true)
        return false;
      row = { ...row, emails: { on: false, declinedAt: null, ...row.emails, noEmailShown: true } };
      return true;
    },
  };
  return {
    memoryStore,
    emailsStore,
    answers,
    get noEmailClaims() {
      return noEmailClaims;
    },
    get row() {
      return row;
    },
  };
}

type World = ReturnType<typeof createWorld>;

async function play(options: {
  readonly world: World;
  readonly script: Parameters<typeof compileScript>[0];
  readonly signedIn?: boolean;
  readonly switchesOn?: boolean;
  readonly text?: string;
  readonly state?: string;
  readonly press?: "yes" | "no";
}) {
  const session = (options.signedIn ?? true) ? CUSTOMER_SESSION : null;
  resetWorld({ session });
  const memoryTools = createBuyerMemoryTools(async () => options.world.memoryStore);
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
    buyerMemory: {
      store: async () => options.world.memoryStore,
      tools: memoryTools,
      reads: { savedKeys: async () => [], kindsOf: async () => [] },
    },
    ...((options.switchesOn ?? true)
      ? { matchEmails: { store: async () => options.world.emailsStore } }
      : {}),
  };
  const response = await handleAiChat(
    new Request(`${ORIGIN}/api/ai/chat`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, host: "localhost:3000" },
      body: JSON.stringify({
        messages: [{ role: "user", text: options.text ?? "2 BHK flats in Adyar to buy" }],
        ...(options.state === undefined ? {} : { state: options.state }),
        ...(options.press === undefined ? {} : { emails: options.press }),
      }),
    }),
    deps,
  );
  const events = (await response.text())
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as ChatStreamEvent);
  const notices = events.flatMap((event) => (event.type === "notice" ? [event] : []));
  return {
    offered: notices.some((notice) => notice.key === OFFER),
    noEmail: notices.some((notice) => notice.key === NO_EMAIL),
    memoryAsked: notices.some((notice) => notice.key === MEMORY_ASK),
    notices,
    replies: events.flatMap((event) => (event.type === "replies" ? event.items : [])),
    state: events.flatMap((event) => (event.type === "state" ? [event.token] : [])).at(-1),
    system: provider.calls[0]?.system ?? "",
  };
}

const SEARCH_THEN_ANSWER = [
  {
    calls: [
      {
        name: "search_properties",
        input: { listingType: "sale", propertyTypes: ["apartment"], bhk: 2, locality: "Adyar" },
      },
    ],
  },
  { text: "Here are the 2 BHK flats listed in Adyar." },
];

describe("UT-ai-eval-match-emails: the offer of daily match emails (ADR-250)", () => {
  let world: World;
  beforeEach(() => {
    world = createWorld({ remembered: true, verifiedEmail: true });
  });

  it("offers once per chat, after a search, with the approved words and the two buttons", async () => {
    const first = await play({ world, script: SEARCH_THEN_ANSWER });
    expect(first.offered).toBe(true);
    expect(first.notices.find((notice) => notice.key === OFFER)?.text).toBe(
      messages.ai.matchEmails.ask,
    );
    expect(first.replies).toEqual([
      { key: "emailMatchesYes", text: messages.ai.replies.emailMatchesYes },
      { key: "emailMatchesNo", text: messages.ai.replies.emailMatchesNo },
    ]);
    // The model is told never to offer or turn them on itself; nothing was recorded without a press.
    expect(first.system).toContain("Never offer, promise or turn on emails yourself");
    expect(world.answers).toEqual([]);

    const second = await play({
      world,
      script: SEARCH_THEN_ANSWER,
      text: "and 3 BHK?",
      ...(first.state === undefined ? {} : { state: first.state }),
    });
    expect(second.offered).toBe(false);
  });

  it("does not offer before any search", async () => {
    const result = await play({
      world,
      text: "what is a sale deed?",
      script: [{ text: "A sale deed is the document that transfers a home to the buyer." }],
    });
    expect(result.offered).toBe(false);
    expect(result.noEmail).toBe(false);
  });

  it("only to a buyer who agreed to be remembered: the memory question comes first", async () => {
    const stranger = createWorld({ remembered: false, verifiedEmail: true });
    const result = await play({ world: stranger, script: SEARCH_THEN_ANSWER });
    expect(result.memoryAsked).toBe(true);
    expect(result.offered).toBe(false);
    expect(result.system).not.toContain("daily email");
  });

  it("without a verified email, says to add one, once, and keeps the usual buttons", async () => {
    const noEmail = createWorld({ remembered: true, verifiedEmail: false });
    const first = await play({ world: noEmail, script: SEARCH_THEN_ANSWER });
    expect(first.offered).toBe(false);
    expect(first.noEmail).toBe(true);
    expect(first.notices.find((notice) => notice.key === NO_EMAIL)?.text).toBe(
      messages.ai.matchEmails.noEmail,
    );
    expect(first.replies.map((reply) => reply.key)).not.toContain("emailMatchesYes");
    const second = await play({
      world: noEmail,
      script: SEARCH_THEN_ANSWER,
      ...(first.state === undefined ? {} : { state: first.state }),
    });
    expect(second.noEmail).toBe(false);
  });

  it("shows the line about adding an email once ever: never again in a new chat (owner, 14 Dec 2026)", async () => {
    const noEmail = createWorld({ remembered: true, verifiedEmail: false });
    const first = await play({ world: noEmail, script: SEARCH_THEN_ANSWER });
    expect(first.noEmail).toBe(true);
    expect(noEmail.row?.emails?.noEmailShown).toBe(true);
    expect(noEmail.noEmailClaims).toBe(1);
    // A new chat (no state), and another after it: no line, and no call to the database, as the row says it was shown.
    for (let chat = 0; chat < 2; chat += 1) {
      const later = await play({ world: noEmail, script: SEARCH_THEN_ANSWER });
      expect(later.noEmail).toBe(false);
      expect(later.offered).toBe(false);
    }
    expect(noEmail.noEmailClaims).toBe(1);
  });

  it("still offers the emails once per chat to a buyer with an email, in each new chat", async () => {
    const withEmail = createWorld({ remembered: true, verifiedEmail: true });
    expect((await play({ world: withEmail, script: SEARCH_THEN_ANSWER })).offered).toBe(true);
    expect((await play({ world: withEmail, script: SEARCH_THEN_ANSWER })).offered).toBe(true);
    expect(withEmail.noEmailClaims).toBe(0);
  });

  it("a press of Yes is recorded by the server before the model runs, and the model is told", async () => {
    const pressed = await play({
      world,
      press: "yes",
      text: messages.ai.replies.emailMatchesYes,
      script: [{ text: "Lovely, I'll email you new matches." }],
    });
    expect(world.answers).toEqual([true]);
    expect(world.row?.emails?.on).toBe(true);
    expect(pressed.system).toContain(
      `pressed ${JSON.stringify(messages.ai.replies.emailMatchesYes)}`,
    );
    expect(pressed.offered).toBe(false);

    const later = await play({ world, script: SEARCH_THEN_ANSWER });
    expect(later.offered).toBe(false);
    expect(later.system).toContain("They get a daily email of new matches");
  });

  it("a press of No keeps the day, so the offer waits", async () => {
    await play({
      world,
      press: "no",
      text: messages.ai.replies.emailMatchesNo,
      script: [{ text: "No problem." }],
    });
    expect(world.answers).toEqual([false]);
    expect(world.row?.emails).toMatchObject({ on: false });
    expect(world.row?.emails?.declinedAt).not.toBeNull();
    const later = await play({ world, script: SEARCH_THEN_ANSWER });
    expect(later.offered).toBe(false);
  });

  it("a guest and the switches off see no offer and no email line in the prompt", async () => {
    const guest = await play({ world, signedIn: false, script: SEARCH_THEN_ANSWER });
    expect(guest.offered).toBe(false);
    expect(guest.system).not.toContain("daily email");

    const off = await play({ world, switchesOn: false, script: SEARCH_THEN_ANSWER });
    expect(off.offered).toBe(false);
    expect(off.noEmail).toBe(false);
    expect(off.system).not.toContain("daily email");

    // A press sent with the switches off records nothing.
    await play({ world, switchesOn: false, press: "yes", script: [{ text: "Sure." }] });
    expect(world.answers).toEqual([]);
  });
});

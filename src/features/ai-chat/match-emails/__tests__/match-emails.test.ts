import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { MailMessage } from "@/server/mail";
import { TOOL_CONTEXT } from "../../tools/__tests__/fixtures";
import {
  emailsAnswerOf,
  mayOfferEmails,
  readEmailsAnswer,
  readEmailsAnswerResult,
} from "../consent";
import { matchEmail, stopLink } from "../email";
import { runMatchEmails, type MatchEmailsJobDeps, type RecipientPage } from "../job";
import {
  hasMatchFilters,
  homePriceText,
  MATCH_EMAIL_MAX,
  pickMatches,
  searchKinds,
  searchPlaces,
  type MatchCandidate,
  type MatchNeeds,
  type MatchRecipient,
} from "../matching";
import { readStopToken, signStopToken } from "../token";

// Made-up buyers, homes and secrets only.
const SECRET = "a-made-up-secret-of-thirty-two-chars!";
const BUYER = "00000000-0000-4000-8000-0000000000c1";
const OTHER = "00000000-0000-4000-8000-0000000000c2";
const NOW = Date.parse("2026-12-14T02:00:00.000Z");
const SINCE = new Date(NOW - 86_400_000).toISOString();
const hoursAgo = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString();

const NEEDS: MatchNeeds = {
  areas: ["Porur"],
  city: "Chennai",
  kinds: ["plot"],
  bedrooms: null,
  budgetMin: null,
  budgetMax: 4_000_000,
  deal: "sale",
  status: null,
};

function candidate(key: string, listedAt: string | null): MatchCandidate {
  return {
    key,
    listedAt,
    title: `Plot ${key}`,
    place: "Porur",
    priceText: "₹38 L",
    path: `/properties/plot-${key.slice(5)}`,
  };
}

function recipient(change: Partial<MatchRecipient> = {}): MatchRecipient {
  return {
    userId: BUYER,
    email: "buyer.one@example.test",
    needs: NEEDS,
    leaveOut: [],
    since: SINCE,
    ...change,
  };
}

describe("UT-ai-match-emails-matching: which new listings go in the email (ADR-250)", () => {
  it("needs a place to match on: an area or a city", () => {
    expect(hasMatchFilters(NEEDS)).toBe(true);
    expect(hasMatchFilters({ ...NEEDS, areas: [] })).toBe(true);
    expect(hasMatchFilters({ ...NEEDS, areas: [], city: null })).toBe(false);
  });

  it("searches each remembered area, or the city alone, and at most three kinds", () => {
    expect(searchPlaces(NEEDS)).toEqual(["Porur"]);
    expect(searchPlaces({ ...NEEDS, areas: [] })).toEqual([null]);
    expect(searchKinds({ ...NEEDS, kinds: [] })).toBeNull();
    expect(searchKinds({ ...NEEDS, kinds: ["plot", "villa", "house", "apartment"] })).toEqual([
      "plot",
      "villa",
      "house",
    ]);
  });

  it("keeps only the ones listed since the last day, newest first", () => {
    const picked = pickMatches(
      [
        candidate("home:old", hoursAgo(30)),
        candidate("home:new", hoursAgo(2)),
        candidate("project:fresh", hoursAgo(1)),
        candidate("home:unknown", null),
        candidate("home:garbled", "not a time"),
      ],
      recipient(),
    );
    expect(picked.map((match) => match.key)).toEqual(["project:fresh", "home:new"]);
  });

  it("leaves out the ones the buyer turned down or liked, and lists each once", () => {
    const picked = pickMatches(
      [
        candidate("home:skipped", hoursAgo(1)),
        candidate("home:keep", hoursAgo(2)),
        candidate("home:keep", hoursAgo(2)),
        candidate("project:liked", hoursAgo(3)),
      ],
      recipient({ leaveOut: ["home:skipped", "project:liked"] }),
    );
    expect(picked.map((match) => match.key)).toEqual(["home:keep"]);
  });

  it("lists at most six", () => {
    const many = Array.from({ length: 9 }, (_unused, index) =>
      candidate(`home:h${index}`, hoursAgo(index + 1)),
    );
    expect(MATCH_EMAIL_MAX).toBe(6);
    expect(pickMatches(many, recipient()).map((match) => match.key)).toEqual([
      "home:h0",
      "home:h1",
      "home:h2",
      "home:h3",
      "home:h4",
      "home:h5",
    ]);
  });

  it("an unreadable start time lists nothing", () => {
    expect(pickMatches([candidate("home:new", hoursAgo(1))], recipient({ since: "x" }))).toEqual(
      [],
    );
  });

  it("writes a price the site's way, a rent by the month, and none for a zero price", () => {
    expect(homePriceText(TOOL_CONTEXT.translate, "sale", 3_800_000)).toBe(
      TOOL_CONTEXT.translate("format.lakh", { value: "38" }),
    );
    expect(homePriceText(TOOL_CONTEXT.translate, "rent", 25_000)).toContain("25,000");
    expect(homePriceText(TOOL_CONTEXT.translate, "sale", 0)).toBeNull();
  });
});

describe("UT-ai-match-emails-token: the one-click stop link (ADR-250)", () => {
  it("reads back the buyer it was signed for", () => {
    const token = signStopToken(BUYER, SECRET);
    expect(readStopToken(token, SECRET)).toBe(BUYER);
  });

  it("refuses a changed id, a changed signature, another secret and no secret", () => {
    const token = signStopToken(BUYER, SECRET);
    const [, signature] = token.split(".");
    expect(readStopToken(`${OTHER}.${signature}`, SECRET)).toBeNull();
    expect(
      readStopToken(`${token.slice(0, -1)}${token.endsWith("A") ? "B" : "A"}`, SECRET),
    ).toBeNull();
    expect(readStopToken(token, "another-made-up-secret-of-32-chars!!")).toBeNull();
    expect(readStopToken(token, undefined)).toBeNull();
  });

  it("refuses anything that is not a token, never throwing", () => {
    for (const bad of [null, 42, "", "abc", `${BUYER}.`, `${BUYER}.a.b`, "x".repeat(200)]) {
      expect(readStopToken(bad, SECRET)).toBeNull();
    }
  });

  it("signs only an account id", () => {
    expect(() => signStopToken("buyer.one@example.test", SECRET)).toThrow();
  });
});

describe("UT-ai-match-emails-consent: the offer's buttons and when it may show (ADR-250)", () => {
  const standing = { remembered: true, on: false, declinedAt: null, noEmailShown: false };

  it("knows its two buttons and reads only yes or no", () => {
    expect(emailsAnswerOf("emailMatchesYes")).toBe("yes");
    expect(emailsAnswerOf("emailMatchesNo")).toBe("no");
    expect(emailsAnswerOf("rememberYes")).toBeUndefined();
    expect(readEmailsAnswer("yes")).toBe("yes");
    expect(readEmailsAnswer(true)).toBeNull();
    expect(readEmailsAnswerResult("no_email")).toBe("no_email");
    expect(readEmailsAnswerResult("maybe")).toBeNull();
  });

  it("offers only to a remembered buyer whose emails are off and who did not just press", () => {
    expect(mayOfferEmails(standing, null)).toBe(true);
    expect(mayOfferEmails(null, null)).toBe(false);
    expect(mayOfferEmails({ ...standing, remembered: false }, null)).toBe(false);
    expect(mayOfferEmails({ ...standing, on: true }, null)).toBe(false);
    expect(mayOfferEmails(standing, "no")).toBe(false);
  });

  it("waits 90 days after a no", () => {
    const now = new Date(NOW);
    const declined = (days: number) => new Date(NOW - days * 86_400_000).toISOString();
    expect(mayOfferEmails({ ...standing, declinedAt: declined(10) }, null, now)).toBe(false);
    expect(mayOfferEmails({ ...standing, declinedAt: declined(90) }, null, now)).toBe(true);
  });
});

describe("UT-ai-match-emails-email: the email itself (ADR-250)", () => {
  it("lists each match with its link, ends with the stop link, and carries the unsubscribe header", () => {
    const stopUrl = stopLink("https://site.example.test/", signStopToken(BUYER, SECRET));
    const mail = matchEmail({
      to: "buyer.one@example.test",
      matches: [candidate("home:new", hoursAgo(1)), candidate("project:fresh", hoursAgo(2))],
      siteUrl: "https://site.example.test/",
      stopUrl,
      translate: TOOL_CONTEXT.translate,
    });
    expect(mail.to).toBe("buyer.one@example.test");
    expect(mail.subject).toBe(TOOL_CONTEXT.translate("ai.matchEmails.email.subject", { count: 2 }));
    expect(mail.text).toContain(
      "Plot home:new · Porur · ₹38 L\n  https://site.example.test/properties/plot-new",
    );
    expect(mail.text).toContain("https://site.example.test/ai-search");
    expect(mail.text.trimEnd().endsWith(stopUrl)).toBe(true);
    expect(mail.unsubscribeUrl).toBe(stopUrl);
    expect(stopUrl.startsWith("https://site.example.test/api/match-emails/stop?token=")).toBe(true);
    // Nothing about what the buyer is looking for: no budget, no kind, no area list.
    expect(mail.text).not.toMatch(/4000000|40 L|budget/iu);
  });
});

function fakeDeps(
  change: Partial<MatchEmailsJobDeps> = {},
  buyers: MatchRecipient[] = [recipient()],
) {
  const sent: MailMessage[] = [];
  const marked: string[] = [];
  const reads: (string | null)[] = [];
  const deps: MatchEmailsJobDeps = {
    readToken: async () => "the-job-token-not-real-0123456789",
    enabled: true,
    stopSecret: SECRET,
    siteUrl: "https://site.example.test",
    translate: TOOL_CONTEXT.translate,
    recipients: async (after, limit): Promise<RecipientPage> => {
      reads.push(after);
      const start = after === null ? 0 : buyers.findIndex((buyer) => buyer.userId === after) + 1;
      const page = buyers.slice(start, start + limit);
      return { recipients: page, rows: page.length, last: page.at(-1)?.userId ?? null };
    },
    candidates: async () => [candidate("home:new", hoursAgo(1))],
    send: async (message) => {
      sent.push(message);
    },
    markSent: async (userId) => {
      marked.push(userId);
    },
    ...change,
  };
  return { deps, sent, marked, reads };
}

describe("UT-ai-match-emails-job: the nightly run (ADR-250)", () => {
  beforeAll(() => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  });
  afterAll(() => {
    vi.useRealTimers();
  });
  const TOKEN = "the-job-token-not-real-0123456789";

  it.each([
    ["no token", null],
    ["an empty token", ""],
    ["a wrong token", "the-job-token-not-real-9876543210"],
  ])("refuses %s and reads nobody", async (_what, token) => {
    const { deps, reads, sent } = fakeDeps();
    expect(await runMatchEmails(deps, token)).toEqual({ allowed: false });
    expect(reads).toEqual([]);
    expect(sent).toEqual([]);
  });

  it("refuses everyone when no token is set", async () => {
    const { deps, reads } = fakeDeps({ readToken: async () => null });
    expect(await runMatchEmails(deps, TOKEN)).toEqual({ allowed: false });
    expect(reads).toEqual([]);
  });

  it("sends nothing with a switch off or no secret for the stop link", async () => {
    for (const change of [{ enabled: false }, { stopSecret: undefined }]) {
      const { deps, reads, sent } = fakeDeps(change);
      expect(await runMatchEmails(deps, TOKEN)).toEqual({ allowed: true, off: true });
      expect(reads).toEqual([]);
      expect(sent).toEqual([]);
    }
  });

  it("sends one email to a buyer with a new match, with a stop link that works, then keeps the time", async () => {
    const { deps, sent, marked } = fakeDeps();
    expect(await runMatchEmails(deps, TOKEN)).toEqual({
      allowed: true,
      off: false,
      buyers: 1,
      sent: 1,
      nothingNew: 0,
      noPlace: 0,
      failed: 0,
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe("buyer.one@example.test");
    const token = new URL(sent[0]?.unsubscribeUrl ?? "https://x.test").searchParams.get("token");
    expect(readStopToken(token, SECRET)).toBe(BUYER);
    expect(marked).toEqual([BUYER]);
  });

  it("sends nothing when nothing new matches, or the buyer kept no place", async () => {
    const quiet = fakeDeps({ candidates: async () => [candidate("home:old", hoursAgo(30))] });
    expect(await runMatchEmails(quiet.deps, TOKEN)).toMatchObject({ sent: 0, nothingNew: 1 });
    expect(quiet.sent).toEqual([]);
    expect(quiet.marked).toEqual([]);

    const placeless = fakeDeps({}, [recipient({ needs: { ...NEEDS, areas: [], city: null } })]);
    expect(await runMatchEmails(placeless.deps, TOKEN)).toMatchObject({ sent: 0, noPlace: 1 });
    expect(placeless.sent).toEqual([]);
  });

  it("one buyer's failure never stops the others", async () => {
    const buyers = [recipient(), recipient({ userId: OTHER, email: "buyer.two@example.test" })];
    const { deps, sent, marked } = fakeDeps(
      {
        send: async (message) => {
          if (message.to === "buyer.one@example.test") throw new Error("refused");
          sent.push(message);
        },
      },
      buyers,
    );
    expect(await runMatchEmails(deps, TOKEN)).toMatchObject({ buyers: 2, sent: 1, failed: 1 });
    expect(sent.map((message) => message.to)).toEqual(["buyer.two@example.test"]);
    expect(marked).toEqual([OTHER]);

    const failedSearch = fakeDeps({ candidates: async () => null });
    expect(await runMatchEmails(failedSearch.deps, TOKEN)).toMatchObject({ failed: 1, sent: 0 });
  });

  it("goes through the buyers a page at a time, from the last id read", async () => {
    const buyers = Array.from({ length: 450 }, (_unused, index) =>
      recipient({
        userId: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
        email: `buyer${index}@example.test`,
      }),
    );
    const { deps, reads, sent } = fakeDeps({}, buyers);
    expect(await runMatchEmails(deps, TOKEN)).toMatchObject({ buyers: 450, sent: 450 });
    expect(reads).toEqual([null, buyers[199]?.userId, buyers[399]?.userId]);
    expect(new Set(sent.map((message) => message.to)).size).toBe(450);
  });
});

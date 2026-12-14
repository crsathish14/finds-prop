import { beforeEach, describe, expect, it, vi } from "vitest";

// UT-ai-match-emails-stop and UT-ai-match-emails-rows (ADR-250): the service-role side with the database faked. The stop
// link checks its signature before anything is read; the job's route answers only to its token; a row of the job's read
// that does not fit is skipped. Made-up ids and secrets only.

const state = vi.hoisted(() => ({
  calls: [] as string[],
  stopError: null as { code: string } | null,
  cronToken: "the-job-token-not-real-0123456789" as string | null,
}));

vi.mock("@/server/env", () => ({
  env: {
    APP_ENV: "local",
    MAIL_FROM: "no-reply@mail.example.test",
    MAIL_REPLY_TO: "support@mail.example.test",
    RATE_LIMIT_HMAC_SECRET: "a-made-up-secret-of-thirty-two-chars!",
    FLAG_AI_MATCH_EMAILS: false,
    FLAG_AI_BUYER_MEMORY: false,
    FLAG_CUSTOMER_EMAIL: false,
  },
}));
vi.mock("@/server/observability", () => ({ reportError: async () => undefined }));
vi.mock(import("@/server/logger"), async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, logger: actual.createLogger({}, { level: "error", write: () => undefined }) };
});
vi.mock("@/server/supabase/admin.server", () => ({
  createAdminSupabase: () => ({
    from: (table: string) => {
      state.calls.push(`from:${table}`);
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: state.cronToken === null ? null : { token: state.cronToken },
              error: null,
            }),
          }),
        }),
      };
    },
    rpc: async (name: string, args: Record<string, unknown>) => {
      state.calls.push(`rpc:${name}:${JSON.stringify(args)}`);
      return { data: state.stopError === null, error: state.stopError };
    },
  }),
}));

const {
  handleMatchEmails,
  handleStopMatchEmails,
  recipientFromRow,
  STOPPED_PATH,
  NOT_STOPPED_PATH,
} = await import("../service");
const { signStopToken } = await import("../token");

const BUYER = "00000000-0000-4000-8000-0000000000c1";
const SECRET = "a-made-up-secret-of-thirty-two-chars!";
const SITE = "http://localhost:3000";

const stopRequest = (token: string | null, method = "GET") =>
  new Request(
    `${SITE}/api/match-emails/stop${token === null ? "" : `?token=${encodeURIComponent(token)}`}`,
    { method },
  );

beforeEach(() => {
  state.calls = [];
  state.stopError = null;
  state.cronToken = "the-job-token-not-real-0123456789";
});

describe("UT-ai-match-emails-stop: the one-click stop link (ADR-250)", () => {
  it("stops the emails of the buyer the link was signed for, then shows the page that says so", async () => {
    const response = await handleStopMatchEmails(stopRequest(signStopToken(BUYER, SECRET)));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`${SITE}${STOPPED_PATH}`);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(state.calls).toEqual([`rpc:match_emails_stop:${JSON.stringify({ p_user_id: BUYER })}`]);
  });

  it.each([
    ["no token", null],
    [
      "a token signed with another secret",
      signStopToken(BUYER, "another-made-up-secret-of-32-chars!!"),
    ],
    ["a cut-short token", signStopToken(BUYER, SECRET).slice(0, 50)],
    ["an id alone", BUYER],
  ])("refuses %s without touching the database", async (_what, token) => {
    const response = await handleStopMatchEmails(stopRequest(token));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`${SITE}${NOT_STOPPED_PATH}`);
    expect(state.calls).toEqual([]);
  });

  it("answers a mail app's one-click POST with a bare status", async () => {
    const good = await handleStopMatchEmails(stopRequest(signStopToken(BUYER, SECRET), "POST"));
    expect(good.status).toBe(200);
    expect(await good.json()).toEqual({ stopped: true });
    const bad = await handleStopMatchEmails(stopRequest("nonsense", "POST"));
    expect(bad.status).toBe(400);
  });

  it("a database failure shows the page that says the link did not work, never an error", async () => {
    state.stopError = { code: "XX000" };
    const response = await handleStopMatchEmails(stopRequest(signStopToken(BUYER, SECRET)));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`${SITE}${NOT_STOPPED_PATH}`);
  });
});

describe("UT-ai-match-emails-route: the nightly job's handler (ADR-250)", () => {
  const post = (headers: Record<string, string>) =>
    new Request(`${SITE}/api/internal/match-emails`, { method: "POST", headers });

  it("refuses a call without the job's token and reads nothing but the token", async () => {
    for (const headers of [{}, { "x-cron-token": "wrong-token-not-real-0123456789ab" }]) {
      state.calls = [];
      const response = await handleMatchEmails(post(headers));
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "unauthorized" });
      expect(state.calls).toEqual(["from:internal_cron_tokens"]);
    }
  });

  it("with the token and a switch off, sends nothing and reads no buyer", async () => {
    const response = await handleMatchEmails(
      post({ "x-cron-token": "the-job-token-not-real-0123456789" }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ off: true });
    expect(state.calls).toEqual(["from:internal_cron_tokens"]);
  });
});

describe("UT-ai-match-emails-rows: a row of the job's read (ADR-250)", () => {
  const row = {
    user_id: BUYER,
    email: "buyer.one@example.test",
    areas: ["Porur"],
    city: "Chennai",
    kinds: ["plot", "castle"],
    bedrooms: null,
    budget_min: null,
    budget_max: 4_000_000,
    deal: "sale",
    status: null,
    leave_out: ["home:skip1"],
    since: "2026-12-13T02:00:00+00:00",
  };

  it("reads the needs as filters and drops a kind the site does not list", () => {
    expect(recipientFromRow(row)).toEqual({
      userId: BUYER,
      email: "buyer.one@example.test",
      needs: {
        areas: ["Porur"],
        city: "Chennai",
        kinds: ["plot"],
        bedrooms: null,
        budgetMin: null,
        budgetMax: 4_000_000,
        deal: "sale",
        status: null,
      },
      leaveOut: ["home:skip1"],
      since: "2026-12-13T02:00:00+00:00",
    });
  });

  it("skips a row that does not fit", () => {
    expect(recipientFromRow({ ...row, email: "not an address" })).toBeNull();
    expect(recipientFromRow({ ...row, user_id: "someone" })).toBeNull();
  });
});

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { adminClient, visitorClient } from "./support/clients";
import { removeTestUser, signInTestCustomer, type TestUser } from "./support/users";

// Outside a request there is no cookie or header store; the handlers below take what they need from the request.
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ getAll: () => [], set: () => undefined }),
}));
vi.mock("server-only", () => ({}));

const { handleMatchEmails, handleStopMatchEmails } = await import("@/features/ai-chat");
const { signStopToken } = await import("@/features/ai-chat/match-emails/token");

// IT-match-emails (ADR-250): the daily match emails against a real database. The opt-in is the customer's own press
// (buyer_match_emails_answer, on their session), the job's list is service-only, the job route answers only to its
// token and does nothing while its switch is off (it is off here), and the stop link turns the emails off with no
// session at all. Nothing is mailed: the switch is off, and the stop link sends no mail.

const RUN = randomUUID().slice(0, 8);
const TOKEN = `fake-token-for-tests-${RUN}-padding-padding`;
const EMAIL = `it-match-${RUN}@example.test`;

const post = (token: string | null) =>
  new Request("http://localhost:3000/api/internal/match-emails", {
    method: "POST",
    headers: token === null ? {} : { "x-cron-token": token },
  });

const stopRequest = (token: string, method: "GET" | "POST" = "GET") =>
  new Request(`http://localhost:3000/api/match-emails/stop?token=${encodeURIComponent(token)}`, {
    method,
  });

describe("IT-match-emails: the daily match emails against a real database (ADR-250)", () => {
  const service = adminClient();
  let customer: TestUser;
  let tokenWasSet = false;

  const standing = async () => {
    const { data, error } = await service
      .from("customer_search_needs")
      .select("email_matches, match_emails_declined_at")
      .eq("user_id", customer.userId)
      .single();
    if (error) throw new Error(`Could not read the needs row (${error.code})`);
    return data;
  };

  const listed = async () => {
    const { data, error } = await service.rpc("match_email_recipients", { p_limit: 500 });
    if (error) throw new Error(`Could not read the recipients (${error.code})`);
    return (data ?? []).filter((row) => row.user_id === customer.userId);
  };

  beforeAll(async () => {
    customer = await signInTestCustomer();
    const existing = await service
      .from("internal_cron_tokens")
      .select("name")
      .eq("name", "match_emails")
      .maybeSingle();
    tokenWasSet = existing.data !== null;
    if (!tokenWasSet) {
      const added = await service
        .from("internal_cron_tokens")
        .insert({ name: "match_emails", token: TOKEN });
      if (added.error) throw new Error(`Could not set the token (${added.error.code})`);
    }
  });

  afterAll(async () => {
    if (!tokenWasSet)
      await service.from("internal_cron_tokens").delete().eq("name", "match_emails");
    await removeTestUser();
  });

  it("says the customer must first let the assistant remember", async () => {
    const { data, error } = await customer.client.rpc("buyer_match_emails_answer", { p_on: true });
    expect(error).toBeNull();
    expect(data).toBe("not_remembered");
  });

  it("says the customer has no verified email yet, and turns nothing on", async () => {
    const remembered = await customer.client.rpc("buyer_memory_answer", { p_remember: true });
    expect(remembered.error).toBeNull();
    const { data, error } = await customer.client.rpc("buyer_match_emails_answer", { p_on: true });
    expect(error).toBeNull();
    expect(data).toBe("no_email");
    expect((await standing()).email_matches).toBe(false);
    expect(await listed()).toEqual([]);
  });

  it("lets the chat show the line about adding an email once ever (owner, 14 Dec 2026)", async () => {
    const first = await customer.client.rpc("buyer_match_emails_no_email_shown");
    expect(first.error).toBeNull();
    expect(first.data).toBe(true);
    const again = await customer.client.rpc("buyer_match_emails_no_email_shown");
    expect(again.error).toBeNull();
    expect(again.data).toBe(false);
    const { error } = await visitorClient().rpc("buyer_match_emails_no_email_shown");
    expect(error).not.toBeNull();
  });

  it("turns the emails on once the email is verified, and lists the customer for the job", async () => {
    const updated = await service.auth.admin.updateUserById(customer.userId, {
      email: EMAIL,
      email_confirm: true,
    });
    expect(updated.error).toBeNull();
    const { data, error } = await customer.client.rpc("buyer_match_emails_answer", { p_on: true });
    expect(error).toBeNull();
    expect(data).toBe("on");
    expect(await standing()).toMatchObject({ email_matches: true, match_emails_declined_at: null });
    const rows = await listed();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.email).toBe(EMAIL);
  });

  it("does not let a visitor or the customer read the job's list", async () => {
    for (const client of [visitorClient(), customer.client]) {
      const { error } = await client.rpc("match_email_recipients", { p_limit: 10 });
      expect(error).not.toBeNull();
    }
  });

  it("refuses the job route without its token, and does nothing with it while the switch is off", async () => {
    for (const token of [null, "wrong-token-for-tests"]) {
      const response = await handleMatchEmails(post(token));
      expect(response.status).toBe(401);
    }
    const stored = await service
      .from("internal_cron_tokens")
      .select("token")
      .eq("name", "match_emails")
      .single();
    const response = await handleMatchEmails(post(stored.data?.token ?? ""));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ off: true });
  });

  it("sends a bad stop link to the page that says it did not work, and changes nothing", async () => {
    const response = await handleStopMatchEmails(stopRequest(`${customer.userId}.not-a-signature`));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("http://localhost:3000/match-emails/not-stopped");
    expect((await standing()).email_matches).toBe(true);
  });

  it("stops the emails with a good stop link and no session, then still answers the second press", async () => {
    const secret = process.env.RATE_LIMIT_HMAC_SECRET ?? "";
    const token = signStopToken(customer.userId, secret);
    const response = await handleStopMatchEmails(stopRequest(token));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("http://localhost:3000/match-emails/stopped");
    const after = await standing();
    expect(after.email_matches).toBe(false);
    expect(after.match_emails_declined_at).not.toBeNull();
    expect(await listed()).toEqual([]);

    const again = await handleStopMatchEmails(stopRequest(token, "POST"));
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ stopped: true });
  });
});

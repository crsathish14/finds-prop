import { describe, expect, it, vi } from "vitest";
import type { AdLead } from "../ad-lead-map";

vi.mock("server-only", () => ({}));
vi.mock("../ad-lead-service", () => ({ createAdLeadStore: vi.fn() }));

const { handleGoogleLeadWebhook } = await import("../google-webhook");

const KEY = "test-key-not-real-0123";
const ENDPOINT = "https://findsprop.example/api/webhooks/google-leads";

function body(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    lead_id: "lead-1",
    form_id: 40000000001,
    campaign_id: 12345678901,
    google_key: KEY,
    user_column_data: [
      { column_id: "FULL_NAME", string_value: "Ravi Kumar" },
      { column_id: "PHONE_NUMBER", string_value: "+919876543210" },
    ],
    ...overrides,
  });
}

const post = (text: string) =>
  new Request(ENDPOINT, {
    method: "POST",
    body: text,
    headers: { "content-type": "application/json" },
  });

function fakeStore(result: string | null | Error = "inbox-1") {
  const recorded: AdLead[] = [];
  return {
    recorded,
    store: {
      async record(lead: AdLead) {
        recorded.push(lead);
        if (result instanceof Error) throw result;
        return result;
      },
    },
  };
}

describe("UT-google-leads-route: the Google lead webhook (ADR-229)", () => {
  it("stores a lead with the right key and answers {}", async () => {
    const { store, recorded } = fakeStore();
    const response = await handleGoogleLeadWebhook(post(body()), { store, key: KEY });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({});
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(recorded).toEqual([
      expect.objectContaining({
        platform: "google",
        leadId: "lead-1",
        formId: "40000000001",
        campaign: "12345678901",
        name: "Ravi Kumar",
        phone: "919876543210",
        isTest: false,
      }),
    ]);
  });

  it("answers 200 to a lead Google sends again", async () => {
    const { store } = fakeStore(null);
    const response = await handleGoogleLeadWebhook(post(body()), { store, key: KEY });
    expect(response.status).toBe(200);
  });

  it.each([
    ["no key", { google_key: undefined }],
    ["a wrong key", { google_key: "test-key-not-real-0124" }],
    ["a key of another length", { google_key: "short" }],
    ["an empty key", { google_key: "" }],
  ])("refuses %s and stores nothing", async (_label, overrides) => {
    const { store, recorded } = fakeStore();
    const response = await handleGoogleLeadWebhook(post(body(overrides)), { store, key: KEY });
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ message: "unauthorized" });
    expect(recorded).toEqual([]);
  });

  it("answers 503 and stores nothing while no key is configured", async () => {
    const { store, recorded } = fakeStore();
    const response = await handleGoogleLeadWebhook(post(body()), { store, key: null });
    expect(response.status).toBe(503);
    expect(recorded).toEqual([]);
  });

  it("refuses a body it cannot read with 400, which Google does not retry", async () => {
    const { store, recorded } = fakeStore();
    const response = await handleGoogleLeadWebhook(post("{not json"), { store, key: KEY });
    expect(response.status).toBe(400);
    expect(recorded).toEqual([]);
  });

  it("refuses a body that is far too large", async () => {
    const { store, recorded } = fakeStore();
    const huge = body({ padding: "x".repeat(70 * 1024) });
    const response = await handleGoogleLeadWebhook(post(huge), { store, key: KEY });
    expect(response.status).toBe(413);
    expect(recorded).toEqual([]);
  });

  it("answers 503 when the lead cannot be stored, so Google tries again", async () => {
    const { store } = fakeStore(new Error("record_ad_lead failed: 08006"));
    const response = await handleGoogleLeadWebhook(post(body()), { store, key: KEY });
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ message: "try again" });
  });
});

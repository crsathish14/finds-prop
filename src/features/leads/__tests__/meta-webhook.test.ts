import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { createFakeMetaLeadReader, MetaLeadReadError, type MetaLead } from "@/server/meta-leads";
import type { AdLead } from "../ad-lead-map";

vi.mock("server-only", () => ({}));
vi.mock("../ad-lead-service", () => ({ createAdLeadStore: vi.fn() }));

const { handleMetaLeadVerify, handleMetaLeadWebhook, signatureMatches } =
  await import("../meta-webhook");

const SETTINGS = {
  appSecret: "test-app-secret-not-real-0123",
  verifyToken: "test-verify-token-not-real",
  accessToken: "test-access-token-not-real-0123456789",
};
const ENDPOINT = "https://findsprop.example/api/webhooks/meta-leads";

const LEAD: MetaLead = {
  id: "111111111111111111",
  adId: "238000000000000001",
  formId: "987654321098765",
  campaignName: "Dec Chennai",
  isOrganic: false,
  fields: [
    { name: "full_name", values: ["Ravi Kumar"] },
    { name: "phone_number", values: ["+919876543210"] },
    { name: "email", values: ["ravi@example.com"] },
    { name: "what_is_your_budget?", values: ["80 lakh"] },
  ],
};

const notice = (leadIds: string[]) =>
  `{"object":"page","entry":[{"id":153125381133,"time":1438292065,"changes":[${leadIds
    .map(
      (id) =>
        `{"field":"leadgen","value":{"leadgen_id":${id},"page_id":123123123,"form_id":987654321098765,"ad_id":238000000000000001,"created_time":1440120384}}`,
    )
    .join(",")}]}]}`;

const sign = (text: string, secret = SETTINGS.appSecret) =>
  `sha256=${createHmac("sha256", secret).update(text).digest("hex")}`;

const post = (text: string, signature: string | null = sign(text)) =>
  new Request(ENDPOINT, {
    method: "POST",
    body: text,
    headers: {
      "content-type": "application/json",
      ...(signature === null ? {} : { "x-hub-signature-256": signature }),
    },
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

describe("UT-meta-leads-verify: Meta's one-time webhook check (ADR-229)", () => {
  const verify = (query: string) =>
    handleMetaLeadVerify(new Request(`${ENDPOINT}?${query}`), { settings: SETTINGS });

  it("echoes the challenge for the right token", async () => {
    const response = verify(
      `hub.mode=subscribe&hub.verify_token=${SETTINGS.verifyToken}&hub.challenge=1158201444`,
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("1158201444");
  });

  it.each([
    ["a wrong token", "hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1"],
    [
      "another mode",
      `hub.mode=unsubscribe&hub.verify_token=${SETTINGS.verifyToken}&hub.challenge=1`,
    ],
    ["no token", "hub.mode=subscribe&hub.challenge=1"],
    [
      "a challenge that is not plain",
      `hub.mode=subscribe&hub.verify_token=${SETTINGS.verifyToken}&hub.challenge=%3Cscript%3E`,
    ],
  ])("refuses %s with 403", async (_label, query) => {
    const response = verify(query);
    expect(response.status).toBe(403);
    expect(await response.text()).toBe("forbidden");
  });
});

describe("UT-meta-leads-route: the Meta lead webhook (ADR-229)", () => {
  it("checks the signature exactly", () => {
    expect(signatureMatches("body", sign("body"), SETTINGS.appSecret)).toBe(true);
    expect(signatureMatches("body ", sign("body"), SETTINGS.appSecret)).toBe(false);
    expect(
      signatureMatches("body", sign("body", "another-secret-0123456"), SETTINGS.appSecret),
    ).toBe(false);
    expect(signatureMatches("body", null, SETTINGS.appSecret)).toBe(false);
    expect(signatureMatches("body", "sha1=abc", SETTINGS.appSecret)).toBe(false);
  });

  it("reads each lead from the Graph API and puts it in the inbox", async () => {
    const reader = createFakeMetaLeadReader([LEAD]);
    const { store, recorded } = fakeStore();
    const response = await handleMetaLeadWebhook(post(notice([LEAD.id])), {
      settings: SETTINGS,
      reader,
      store,
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({});
    expect(reader.asked).toEqual([LEAD.id]);
    expect(recorded).toEqual([
      {
        platform: "meta",
        leadId: LEAD.id,
        formId: "987654321098765",
        campaign: "Dec Chennai",
        name: "Ravi Kumar",
        phone: "919876543210",
        email: "ravi@example.com",
        message: "What is your budget: 80 lakh",
        isTest: false,
      },
    ]);
  });

  it.each([
    ["no signature", null],
    ["a signature made with another secret", "sha256=" + "0".repeat(64)],
  ])("refuses %s, reads and stores nothing", async (_label, signature) => {
    const reader = createFakeMetaLeadReader([LEAD]);
    const { store, recorded } = fakeStore();
    const text = notice([LEAD.id]);
    const response = await handleMetaLeadWebhook(post(text, signature), {
      settings: SETTINGS,
      reader,
      store,
    });
    expect(response.status).toBe(401);
    expect(reader.asked).toEqual([]);
    expect(recorded).toEqual([]);
  });

  it("answers 503 while the app secret or token is not configured", async () => {
    const response = await handleMetaLeadWebhook(post(notice([LEAD.id])), {
      settings: { ...SETTINGS, accessToken: null },
      reader: createFakeMetaLeadReader([LEAD]),
      store: fakeStore().store,
    });
    expect(response.status).toBe(503);
  });

  it("skips a lead Meta does not know (the dashboard sample) and still answers 200", async () => {
    const { store, recorded } = fakeStore();
    const response = await handleMetaLeadWebhook(post(notice(["444444444444", LEAD.id])), {
      settings: SETTINGS,
      reader: createFakeMetaLeadReader([LEAD]),
      store,
    });
    expect(response.status).toBe(200);
    expect(recorded.map((lead) => lead.leadId)).toEqual([LEAD.id]);
  });

  it("answers 503 when the token is refused, so Meta sends the notice again", async () => {
    const response = await handleMetaLeadWebhook(post(notice([LEAD.id])), {
      settings: SETTINGS,
      reader: createFakeMetaLeadReader([], { failWith: new MetaLeadReadError("auth", "refused") }),
      store: fakeStore().store,
    });
    expect(response.status).toBe(503);
  });

  it("answers 503 when a lead cannot be stored, after trying the others", async () => {
    const second = { ...LEAD, id: "222222222222222222" };
    const { store, recorded } = fakeStore(new Error("record_ad_lead failed: 08006"));
    const response = await handleMetaLeadWebhook(post(notice([LEAD.id, second.id])), {
      settings: SETTINGS,
      reader: createFakeMetaLeadReader([LEAD, second]),
      store,
    });
    expect(response.status).toBe(503);
    expect(recorded).toHaveLength(2);
  });

  it("answers 200 to a body with no lead in it, and 400 to one it cannot read", async () => {
    const options = {
      settings: SETTINGS,
      reader: createFakeMetaLeadReader(),
      store: fakeStore().store,
    };
    const other = '{"object":"page","entry":[{"changes":[{"field":"feed","value":{}}]}]}';
    expect((await handleMetaLeadWebhook(post(other), options)).status).toBe(200);
    expect((await handleMetaLeadWebhook(post("{oops"), options)).status).toBe(400);
  });
});

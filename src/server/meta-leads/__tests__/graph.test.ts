import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createGraphLeadReader, META_GRAPH_VERSION, MetaLeadReadError } from "..";

const TOKEN = "test-access-token-not-real-0123456789";
const SECRET = "test-app-secret-not-real-0123";

interface Call {
  url: URL;
  headers: Record<string, string>;
}

function fakeFetch(answers: { status: number; body: string }[]) {
  const calls: Call[] = [];
  const fetcher = (async (input: URL | RequestInfo, init?: RequestInit) => {
    calls.push({
      url: new URL(String(input)),
      headers: (init?.headers ?? {}) as Record<string, string>,
    });
    const answer = answers[Math.min(calls.length - 1, answers.length - 1)] ?? {
      status: 500,
      body: "",
    };
    return new Response(answer.body, { status: answer.status });
  }) as typeof fetch;
  return { fetcher, calls };
}

const LEAD_BODY =
  '{"id":123456789012345678,"created_time":"2026-12-01T10:00:00+0000","ad_id":238000000000000001,' +
  '"form_id":987654321098765,"campaign_name":"Dec Chennai","is_organic":false,' +
  '"field_data":[{"name":"full_name","values":["Ravi Kumar"]},{"name":"phone_number","values":["+919876543210"]}]}';

describe("UT-meta-graph-reader: reading one lead from the Graph API (ADR-229)", () => {
  it("asks the pinned version with the token in the header, never in the address, and keeps long ids exact", async () => {
    const { fetcher, calls } = fakeFetch([{ status: 200, body: LEAD_BODY }]);
    const reader = createGraphLeadReader({
      accessToken: TOKEN,
      appSecret: SECRET,
      fetchImpl: fetcher,
    });
    const lead = await reader.read("123456789012345678");
    expect(lead).toEqual({
      id: "123456789012345678",
      adId: "238000000000000001",
      formId: "987654321098765",
      campaignName: "Dec Chennai",
      isOrganic: false,
      fields: [
        { name: "full_name", values: ["Ravi Kumar"] },
        { name: "phone_number", values: ["+919876543210"] },
      ],
    });
    const [call] = calls;
    expect(call?.url.pathname).toBe(`/${META_GRAPH_VERSION}/123456789012345678`);
    expect(call?.url.toString()).not.toContain(TOKEN);
    expect(call?.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(call?.url.searchParams.get("appsecret_proof")).toBe(
      createHmac("sha256", SECRET).update(TOKEN).digest("hex"),
    );
  });

  it("asks again with the guide's fields when Meta refuses the extra ones", async () => {
    const { fetcher, calls } = fakeFetch([
      { status: 400, body: '{"error":{"code":100,"message":"nonexisting field"}}' },
      { status: 200, body: '{"id":"1","field_data":[]}' },
    ]);
    const lead = await createGraphLeadReader({ accessToken: TOKEN, fetchImpl: fetcher }).read("1");
    expect(lead.campaignName).toBeNull();
    expect(calls.map((call) => call.url.searchParams.get("fields"))).toEqual([
      "id,created_time,ad_id,form_id,campaign_name,is_organic,field_data",
      "id,created_time,ad_id,form_id,field_data",
    ]);
  });

  it.each([
    [401, '{"error":{"code":190}}', "auth"],
    [403, '{"error":{"code":200}}', "auth"],
    [404, "{}", "not_found"],
    // Meta gives code 100 for a missing permission too: tried again later, never skipped.
    [400, '{"error":{"code":100}}', "failed"],
    [500, "oops", "failed"],
  ])("reads a %s answer as %s", async (status, body, failure) => {
    const { fetcher } = fakeFetch([{ status, body }]);
    const reading = createGraphLeadReader({ accessToken: TOKEN, fetchImpl: fetcher }).read("42");
    await expect(reading).rejects.toMatchObject({ name: "MetaLeadReadError", failure });
  });

  it("never asks Meta for an id that is not a Meta id", async () => {
    const { fetcher, calls } = fakeFetch([{ status: 200, body: LEAD_BODY }]);
    const reading = createGraphLeadReader({ accessToken: TOKEN, fetchImpl: fetcher }).read("../me");
    await expect(reading).rejects.toBeInstanceOf(MetaLeadReadError);
    expect(calls).toEqual([]);
  });

  it("gives up after the timeout", async () => {
    const hanging = ((_input: URL | RequestInfo, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      })) as typeof fetch;
    const reading = createGraphLeadReader({
      accessToken: TOKEN,
      fetchImpl: hanging,
      timeoutMs: 20,
    }).read("42");
    await expect(reading).rejects.toMatchObject({ failure: "timeout" });
  });

  it("keeps the token out of every error", async () => {
    const { fetcher } = fakeFetch([{ status: 500, body: `{"error":{"message":"${TOKEN}"}}` }]);
    const reading = createGraphLeadReader({ accessToken: TOKEN, fetchImpl: fetcher }).read("42");
    await expect(reading).rejects.toSatisfy(
      (error: unknown) => error instanceof Error && !error.message.includes(TOKEN),
    );
  });
});

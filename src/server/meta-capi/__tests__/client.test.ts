import { describe, expect, it } from "vitest";
import { META_GRAPH_VERSION } from "../../meta-leads/types";
import { createConversionsClient } from "../client";
import { MetaCapiError, type MetaServerEvent } from "../types";

const TOKEN = "test-capi-token-not-real-0123456789";
const PIXEL = "1234567890123";

const EVENT: MetaServerEvent = {
  event_name: "Lead",
  event_time: 1797069600,
  event_id: "00000000-0000-4000-8000-000000000001",
  action_source: "website",
  event_source_url: "https://findsprop.test/en/projects/kadal-vista",
  user_data: { client_user_agent: "Mozilla/5.0", client_ip_address: "203.0.113.7" },
  custom_data: { content_type: "project", content_ids: ["kadal-vista"] },
};

interface Call {
  url: string;
  init: RequestInit | undefined;
}

function fakeFetch(answer: { status: number; body: string } | Error) {
  const calls: Call[] = [];
  const fetcher = (async (input: URL | RequestInfo, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    if (answer instanceof Error) throw answer;
    return new Response(answer.body, { status: answer.status });
  }) as typeof fetch;
  return { fetcher, calls };
}

describe("UT-meta-capi-client: one POST to the Conversions API (ADR-245)", () => {
  it("posts the event to the pinned version with the token in the header only", async () => {
    const { fetcher, calls } = fakeFetch({
      status: 200,
      body: '{"events_received":1,"messages":[],"fbtrace_id":"AbC"}',
    });
    await createConversionsClient({ pixelId: PIXEL, accessToken: TOKEN, fetchImpl: fetcher }).send(
      EVENT,
    );
    const [call] = calls;
    expect(call?.url).toBe(`https://graph.facebook.com/${META_GRAPH_VERSION}/${PIXEL}/events`);
    expect(call?.url).not.toContain(TOKEN);
    expect(call?.init?.method).toBe("POST");
    expect((call?.init?.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`);
    const body = JSON.parse(String(call?.init?.body)) as Record<string, unknown>;
    expect(body).toEqual({ data: [EVENT] });
    expect(String(call?.init?.body)).not.toContain(TOKEN);
    expect(call?.init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("adds the test events code only when it is set", async () => {
    const { fetcher, calls } = fakeFetch({ status: 200, body: '{"events_received":1}' });
    await createConversionsClient({
      pixelId: PIXEL,
      accessToken: TOKEN,
      testEventCode: "TEST12345",
      fetchImpl: fetcher,
    }).send(EVENT);
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({
      data: [EVENT],
      test_event_code: "TEST12345",
    });
  });

  it("names a refused token as auth, and never puts the token in the error", async () => {
    const { fetcher } = fakeFetch({
      status: 400,
      body: `{"error":{"message":"Invalid OAuth access token ${TOKEN}","code":190}}`,
    });
    const sending = createConversionsClient({
      pixelId: PIXEL,
      accessToken: TOKEN,
      fetchImpl: fetcher,
    }).send(EVENT);
    await expect(sending).rejects.toMatchObject({ name: "MetaCapiError", reason: "auth" });
    await sending.catch((error: unknown) => {
      expect(String((error as Error).message)).not.toContain(TOKEN);
    });
  });

  it("treats another refusal, or a count other than one, as a failure", async () => {
    const refused = fakeFetch({ status: 400, body: '{"error":{"code":100}}' });
    await expect(
      createConversionsClient({
        pixelId: PIXEL,
        accessToken: TOKEN,
        fetchImpl: refused.fetcher,
      }).send(EVENT),
    ).rejects.toMatchObject({ reason: "refused" });
    const none = fakeFetch({ status: 200, body: '{"events_received":0}' });
    await expect(
      createConversionsClient({ pixelId: PIXEL, accessToken: TOKEN, fetchImpl: none.fetcher }).send(
        EVENT,
      ),
    ).rejects.toBeInstanceOf(MetaCapiError);
  });

  it("names a timeout and an unreachable host", async () => {
    const timeout = Object.assign(new Error("slow"), { name: "TimeoutError" });
    await expect(
      createConversionsClient({
        pixelId: PIXEL,
        accessToken: TOKEN,
        fetchImpl: fakeFetch(timeout).fetcher,
      }).send(EVENT),
    ).rejects.toMatchObject({ reason: "timeout" });
    await expect(
      createConversionsClient({
        pixelId: PIXEL,
        accessToken: TOKEN,
        fetchImpl: fakeFetch(new TypeError("fetch failed")).fetcher,
      }).send(EVENT),
    ).rejects.toMatchObject({ reason: "unreachable" });
  });
});

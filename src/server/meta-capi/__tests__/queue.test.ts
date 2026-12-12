import { describe, expect, it, vi } from "vitest";
import { createLogger } from "../../logger";
import { createConversionsClient } from "../client";
import { queueMetaConversion, type MetaConversionDeps, type MetaConversionRequest } from "../queue";
import type { MetaRequestFacts } from "../types";

const KEY = "00000000-0000-4000-8000-000000000001";
const TOKEN = "test-capi-token-not-real-0123456789";
const PIXEL = "1234567890123";
const UA = "Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile";

const REQUEST: MetaRequestFacts = {
  referer: "https://findsprop.test/en/projects/kadal-vista",
  ip: "203.0.113.7",
  userAgent: UA,
  fbp: "fb.1.1765530000000.1234567890",
  fbc: null,
};

const lead = (overrides: Partial<MetaConversionRequest> = {}): MetaConversionRequest => ({
  consent: true,
  eventName: "Lead",
  eventId: KEY,
  contentType: "project",
  contentId: "kadal-vista",
  requestId: "req-1",
  route: "submitProjectLead",
  ...overrides,
});

/** Real payload and client, a fake fetch, and `after()` kept as a list the test runs itself. */
function harness(
  options: {
    answer?: { status: number; body: string } | Error;
    config?: MetaConversionDeps["config"];
    readRequest?: MetaConversionDeps["readRequest"];
  } = {},
) {
  const fetched: Array<{ url: string; body: string }> = [];
  const fetchImpl = (async (input: URL | RequestInfo, init?: RequestInit) => {
    fetched.push({ url: String(input), body: String(init?.body) });
    const answer = options.answer ?? { status: 200, body: '{"events_received":1}' };
    if (answer instanceof Error) throw answer;
    return new Response(answer.body, { status: answer.status });
  }) as typeof fetch;
  const scheduled: Array<() => Promise<void>> = [];
  const lines: string[] = [];
  const reportError = vi.fn<MetaConversionDeps["reportError"]>(async () => undefined);
  const readRequest = vi.fn(options.readRequest ?? (async () => REQUEST));
  const deps: MetaConversionDeps = {
    config: options.config ?? (() => ({ pixelId: PIXEL, accessToken: TOKEN })),
    readRequest,
    after: (work) => {
      scheduled.push(work);
    },
    client: (config) => createConversionsClient({ ...config, fetchImpl }),
    siteUrl: "https://findsprop.test",
    now: () => new Date("2026-12-12T10:00:00Z"),
    log: createLogger({}, { write: (line) => lines.push(line) }),
    reportError,
  };
  const runAfter = async () => {
    for (const work of scheduled.splice(0)) await work();
  };
  return { deps, fetched, scheduled, lines, reportError, readRequest, runAfter };
}

describe("UT-meta-capi-consent: only after Accept (ADR-245)", () => {
  it.each([
    ["rejected (false)", false],
    ["unanswered (no flag)", undefined],
    ["anything but true", "true"],
    ["null", null],
  ])("a visitor who %s triggers no send and nothing is read", async (_name, consent) => {
    const { deps, fetched, scheduled, readRequest } = harness();
    await queueMetaConversion(lead({ consent }), deps);
    expect(readRequest).not.toHaveBeenCalled();
    expect(scheduled).toHaveLength(0);
    expect(fetched).toHaveLength(0);
  });

  it("an _fbp cookie alone is not consent", async () => {
    const { deps, fetched, scheduled } = harness();
    await queueMetaConversion(lead({ consent: undefined }), deps);
    expect(scheduled).toHaveLength(0);
    expect(fetched).toHaveLength(0);
  });

  it("does nothing without the token or the Pixel id (dev, preview, CI)", async () => {
    const { deps, fetched, scheduled, readRequest } = harness({ config: () => null });
    await queueMetaConversion(lead(), deps);
    expect(readRequest).not.toHaveBeenCalled();
    expect(scheduled).toHaveLength(0);
    expect(fetched).toHaveLength(0);
  });
});

describe("UT-meta-capi-queue: after the answer, never in the way (ADR-245)", () => {
  it("after Accept, sends one event after the answer, with the form's key as its id", async () => {
    const { deps, fetched, scheduled, runAfter } = harness();
    await queueMetaConversion(lead({ eventName: "Schedule" }), deps);
    expect(fetched).toHaveLength(0);
    expect(scheduled).toHaveLength(1);
    await runAfter();
    expect(fetched).toHaveLength(1);
    const body = JSON.parse(fetched[0]?.body ?? "{}") as {
      data: Array<Record<string, unknown>>;
    };
    expect(body.data).toHaveLength(1);
    expect(body.data[0]).toMatchObject({
      event_name: "Schedule",
      event_id: KEY,
      action_source: "website",
      custom_data: { content_type: "project", content_ids: ["kadal-vista"] },
    });
  });

  it("logs and reports a Meta failure, never throws, and never logs the token", async () => {
    const { deps, lines, reportError, runAfter } = harness({
      answer: { status: 400, body: '{"error":{"code":190}}' },
    });
    await queueMetaConversion(lead(), deps);
    await expect(runAfter()).resolves.toBeUndefined();
    expect(reportError).toHaveBeenCalledOnce();
    expect(reportError.mock.calls[0]?.[1]).toMatchObject({
      source: "action",
      requestId: "req-1",
      route: "submitProjectLead:meta-capi",
      errorCode: "META_CAPI_AUTH",
    });
    const text = lines.join("\n");
    expect(text).toContain("meta capi send failed");
    expect(text).not.toContain(TOKEN);
  });

  it("a timeout or an unreachable host is reported the same way", async () => {
    const { deps, reportError, runAfter } = harness({
      answer: Object.assign(new Error("slow"), { name: "TimeoutError" }),
    });
    await queueMetaConversion(lead(), deps);
    await runAfter();
    expect(reportError.mock.calls[0]?.[1].errorCode).toBe("META_CAPI_TIMEOUT");
  });

  it("an error tracker that fails changes nothing", async () => {
    const { deps, reportError, runAfter } = harness({ answer: new TypeError("fetch failed") });
    reportError.mockRejectedValue(new Error("tracker down"));
    await queueMetaConversion(lead(), deps);
    await expect(runAfter()).resolves.toBeUndefined();
  });

  it("a request it cannot read is skipped without throwing", async () => {
    const { deps, scheduled } = harness({
      readRequest: async () => {
        throw new Error("headers() outside a request");
      },
    });
    await expect(queueMetaConversion(lead(), deps)).resolves.toBeUndefined();
    expect(scheduled).toHaveLength(0);
  });

  it("skips the event when the browser sent no user agent", async () => {
    const { deps, scheduled } = harness({
      readRequest: async () => ({ ...REQUEST, userAgent: null }),
    });
    await queueMetaConversion(lead(), deps);
    expect(scheduled).toHaveLength(0);
  });
});

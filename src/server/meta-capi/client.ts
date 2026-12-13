import { META_GRAPH_VERSION } from "../meta-leads/types";
import {
  META_CAPI_TIMEOUT_MS,
  MetaCapiError,
  type MetaConversionsClient,
  type MetaServerEvent,
} from "./types";

/**
 * The Conversions API sender: `POST https://graph.facebook.com/{version}/{pixel id}/events` with `{ data: [event] }`
 * (ADR-245). The version is the one the ad-leads reader pins (checked on Meta's changelog again on 12 Dec 2026: v27.0
 * is still the newest). The token travels in the Authorization header, never in the address or the body, so it cannot
 * reach a log line. No `appsecret_proof`: the Conversions API token belongs to the Pixel's own system user, not the
 * ad-leads app whose secret we hold. `test_event_code` is added only when set (Events Manager, Test events).
 */
const GRAPH_HOST = "https://graph.facebook.com";

export interface ConversionsClientOptions {
  pixelId: string;
  accessToken: string;
  testEventCode?: string | undefined;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function errorCode(body: unknown): number | null {
  return isObject(body) && isObject(body.error) && typeof body.error.code === "number"
    ? body.error.code
    : null;
}

function failureFor(status: number, code: number | null): MetaCapiError {
  const detail = `meta capi answered ${status}/${code ?? "-"}`;
  if (status === 401 || status === 403 || code === 190 || code === 10) {
    return new MetaCapiError("auth", detail);
  }
  return new MetaCapiError("refused", detail);
}

export function createConversionsClient(options: ConversionsClientOptions): MetaConversionsClient {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? META_CAPI_TIMEOUT_MS;
  const address = `${GRAPH_HOST}/${META_GRAPH_VERSION}/${options.pixelId}/events`;

  return {
    async send(event: MetaServerEvent) {
      const body = {
        data: [event],
        ...(options.testEventCode ? { test_event_code: options.testEventCode } : {}),
      };
      let response: Response;
      try {
        response = await fetchImpl(address, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${options.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(timeoutMs),
          cache: "no-store",
        });
      } catch (error) {
        const timedOut =
          error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
        throw new MetaCapiError(
          timedOut ? "timeout" : "unreachable",
          timedOut ? "meta capi timed out" : "meta capi unreachable",
        );
      }
      let answer: unknown = null;
      try {
        answer = JSON.parse(await response.text());
      } catch {
        answer = null;
      }
      if (!response.ok) throw failureFor(response.status, errorCode(answer));
      // Meta answers how many events it took; anything but our one is a refusal, not a success.
      if (isObject(answer) && typeof answer.events_received === "number") {
        if (answer.events_received !== 1) {
          throw new MetaCapiError("refused", `meta capi took ${answer.events_received} of 1`);
        }
      }
    },
  };
}

import { createHmac } from "node:crypto";
import {
  META_GRAPH_VERSION,
  META_TIMEOUT_MS,
  MetaLeadReadError,
  type MetaLead,
  type MetaLeadField,
  type MetaLeadReader,
} from "./types";

/**
 * The Graph API reader: `GET https://graph.facebook.com/{version}/{lead id}?fields=…`. The token travels in the
 * Authorization header, never in the address, and with `appsecret_proof` (an HMAC of the token with the app secret)
 * so a stolen token alone cannot be used from elsewhere when the app requires the proof.
 *
 * `campaign_name` and `is_organic` are asked for, but Meta's retrieval guide shows only `id, created_time, ad_id,
 * form_id, field_data`; if Meta refuses the extra fields (error code 100), the call is made again with the guide's
 * fields only, so a lead is never lost for a missing campaign name.
 */
const GRAPH_HOST = "https://graph.facebook.com";
const FULL_FIELDS = "id,created_time,ad_id,form_id,campaign_name,is_organic,field_data";
const CORE_FIELDS = "id,created_time,ad_id,form_id,field_data";
const LEAD_ID = /^\d{1,30}$/;

export interface GraphLeadReaderOptions {
  accessToken: string;
  appSecret?: string | undefined;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const textOf = (value: unknown): string | null => {
  if (typeof value === "string" && value.trim() !== "") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
};

function fieldsOf(value: unknown): MetaLeadField[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!isObject(entry)) return [];
    const name = textOf(entry.name);
    if (!name) return [];
    const values = Array.isArray(entry.values)
      ? entry.values.map(textOf).filter((item): item is string => item !== null)
      : [];
    return [{ name, values }];
  });
}

/** Reads the lead from Graph's answer. Long ids are kept as text by the caller before parsing. */
export function leadFromGraph(body: unknown, leadId: string): MetaLead {
  if (!isObject(body)) throw new MetaLeadReadError("failed", "graph answer is not an object");
  return {
    id: textOf(body.id) ?? leadId,
    adId: textOf(body.ad_id),
    formId: textOf(body.form_id),
    campaignName: textOf(body.campaign_name),
    isOrganic: typeof body.is_organic === "boolean" ? body.is_organic : null,
    fields: fieldsOf(body.field_data),
  };
}

const LONG_IDS = /"(id|ad_id|form_id|adset_id|campaign_id)"\s*:\s*(\d+)/g;

function failureFor(status: number, code: number | null): MetaLeadReadError {
  if (
    status === 401 ||
    code === 190 ||
    code === 10 ||
    (code !== null && code >= 200 && code < 300)
  ) {
    return new MetaLeadReadError(
      "auth",
      `graph refused the token or permission (${status}/${code ?? "-"})`,
    );
  }
  // Code 100 is left out on purpose: Meta also answers it for a missing permission, and a real lead must be retried,
  // never skipped.
  if (status === 404 || code === 803) {
    return new MetaLeadReadError("not_found", `graph has no such lead (${status}/${code ?? "-"})`);
  }
  return new MetaLeadReadError("failed", `graph answered ${status}/${code ?? "-"}`);
}

export function createGraphLeadReader(options: GraphLeadReaderOptions): MetaLeadReader {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? META_TIMEOUT_MS;
  const proof = options.appSecret
    ? createHmac("sha256", options.appSecret).update(options.accessToken).digest("hex")
    : null;

  async function call(leadId: string, fields: string) {
    const address = new URL(`${GRAPH_HOST}/${META_GRAPH_VERSION}/${leadId}`);
    address.searchParams.set("fields", fields);
    if (proof) address.searchParams.set("appsecret_proof", proof);
    let response: Response;
    try {
      response = await fetchImpl(address, {
        headers: { Authorization: `Bearer ${options.accessToken}` },
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });
    } catch (error) {
      const timedOut =
        error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
      throw new MetaLeadReadError(
        timedOut ? "timeout" : "failed",
        timedOut ? "graph timed out" : "graph unreachable",
      );
    }
    const text = await response.text();
    let body: unknown = null;
    try {
      body = JSON.parse(text.replace(LONG_IDS, '"$1":"$2"'));
    } catch {
      body = null;
    }
    return { response, body };
  }

  return {
    async read(leadId) {
      if (!LEAD_ID.test(leadId))
        throw new MetaLeadReadError("not_found", "lead id is not a Meta id");
      let { response, body } = await call(leadId, FULL_FIELDS);
      const code = (answer: unknown) =>
        isObject(answer) && isObject(answer.error) && typeof answer.error.code === "number"
          ? answer.error.code
          : null;
      // The extra fields refused: ask again with the guide's own fields.
      if (!response.ok && response.status === 400 && code(body) === 100) {
        ({ response, body } = await call(leadId, CORE_FIELDS));
      }
      if (!response.ok) throw failureFor(response.status, code(body));
      return leadFromGraph(body, leadId);
    },
  };
}

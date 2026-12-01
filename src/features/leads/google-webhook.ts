import "server-only";
import { env } from "@/server/env";
import { logger } from "@/server/logger";
import { reportError } from "@/server/observability";
import { readRequestId } from "@/server/request-id";
import { sameSecret } from "@/server/webhooks/same-secret";
import { parseGoogleLead } from "./ad-lead-map";
import { createAdLeadStore, type AdLeadStore } from "./ad-lead-service";

const noStore = { "Cache-Control": "no-store" };
/** Google's body is a few kilobytes; anything far larger is not a lead. */
const BODY_LIMIT = 64 * 1024;

const answer = (status: number, body: Record<string, string> = {}) =>
  Response.json(body, { status, headers: noStore });

/**
 * The body of `POST /api/webhooks/google-leads` (ADR-229 part B). Google Ads sends each new lead-form lead here with
 * the key the admin typed into the form's webhook settings. Order: size, parse, key (constant time), store, answer.
 * Google retries a 5xx and not a 4xx, so a wrong key or a bad body is 4xx and a failure of ours is 503. The answer to
 * a good call is `{}`. Logs hold ids only, never the name, phone, email or answers. `overrides` is for tests.
 */
export async function handleGoogleLeadWebhook(
  request: Request,
  overrides: { store?: AdLeadStore; key?: string | null } = {},
): Promise<Response> {
  const requestId = readRequestId(request.headers) ?? crypto.randomUUID();
  const log = logger.child({ requestId, route: "google-leads" });
  const expected =
    overrides.key === undefined ? (env.GOOGLE_LEADS_WEBHOOK_KEY ?? null) : overrides.key;
  if (!expected) {
    log.warn("google lead refused: no webhook key configured");
    return answer(503, { message: "unavailable" });
  }
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > BODY_LIMIT) return answer(413, { message: "too large" });
  const rawBody = await request.text();
  if (rawBody.length > BODY_LIMIT) return answer(413, { message: "too large" });

  const parsed = parseGoogleLead(rawBody);
  if (!parsed.ok) {
    log.warn("google lead refused: body not readable");
    return answer(400, { message: "bad request" });
  }
  if (!parsed.key || !sameSecret(parsed.key, expected)) {
    log.warn("google lead refused: key missing or wrong");
    return answer(401, { message: "unauthorized" });
  }

  const { lead } = parsed;
  try {
    const store = overrides.store ?? createAdLeadStore(requestId);
    const inboxId = await store.record(lead);
    log.info("google lead received", {
      leadId: lead.leadId,
      formId: lead.formId,
      inboxId,
      repeated: inboxId === null,
      test: lead.isTest,
      complete: lead.phone !== null && lead.name !== null,
    });
    return answer(200);
  } catch (error) {
    log.error("google lead not stored", { leadId: lead.leadId, error });
    await reportError(error, { source: "handler", requestId, route: "google-leads" });
    return answer(503, { message: "try again" });
  }
}

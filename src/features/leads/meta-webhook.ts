import "server-only";
import { createHmac } from "node:crypto";
import { env } from "@/server/env";
import { logger } from "@/server/logger";
import { createGraphLeadReader, MetaLeadReadError, type MetaLeadReader } from "@/server/meta-leads";
import { reportError } from "@/server/observability";
import { readRequestId } from "@/server/request-id";
import { sameSecret } from "@/server/webhooks/same-secret";
import { metaLeadToAdLead, parseMetaNotices } from "./ad-lead-map";
import { createAdLeadStore, type AdLeadStore } from "./ad-lead-service";

const noStore = { "Cache-Control": "no-store" };
/** Meta batches up to a few dozen changes; anything far larger is not a lead notice. */
const BODY_LIMIT = 256 * 1024;
/** The challenge Meta sends is a number; anything else is not echoed back. */
const CHALLENGE = /^[A-Za-z0-9_-]{1,200}$/;

export interface MetaWebhookSettings {
  appSecret: string | null;
  verifyToken: string | null;
  accessToken: string | null;
}

export interface MetaWebhookOverrides {
  settings?: MetaWebhookSettings;
  store?: AdLeadStore;
  reader?: MetaLeadReader;
}

const settingsFromEnv = (): MetaWebhookSettings => ({
  appSecret: env.META_APP_SECRET ?? null,
  verifyToken: env.META_LEADS_VERIFY_TOKEN ?? null,
  accessToken: env.META_LEADS_ACCESS_TOKEN ?? null,
});

/**
 * `GET /api/webhooks/meta-leads`: Meta's check when the webhook is set up (`hub.mode=subscribe`, `hub.verify_token`,
 * `hub.challenge`). The token is compared in constant time; the challenge is echoed as plain text only when it matches.
 */
export function handleMetaLeadVerify(
  request: Request,
  overrides: MetaWebhookOverrides = {},
): Response {
  const { verifyToken } = overrides.settings ?? settingsFromEnv();
  const query = new URL(request.url).searchParams;
  const challenge = query.get("hub.challenge") ?? "";
  const token = query.get("hub.verify_token") ?? "";
  if (
    !verifyToken ||
    query.get("hub.mode") !== "subscribe" ||
    !sameSecret(token, verifyToken) ||
    !CHALLENGE.test(challenge)
  ) {
    logger.warn("meta lead verify refused", { route: "meta-leads" });
    return new Response("forbidden", { status: 403, headers: noStore });
  }
  return new Response(challenge, {
    status: 200,
    headers: { ...noStore, "Content-Type": "text/plain" },
  });
}

/** `sha256=<hex>` over the raw body with the app secret, compared in constant time. */
export function signatureMatches(
  rawBody: string,
  header: string | null,
  appSecret: string,
): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  return sameSecret(header.slice("sha256=".length).toLowerCase(), expected);
}

/**
 * `POST /api/webhooks/meta-leads` (ADR-229 part B). Order: size, signature (`X-Hub-Signature-256`, app secret), parse,
 * then for each `leadgen` change read the lead from the Graph API (adapter with a timeout) and put it in the inbox.
 * Meta retries anything but a 200, so: a lead Meta plainly says it does not have (404, code 803) is skipped and logged; a
 * lead that could not be read or stored makes the answer 503, and Meta sends the batch again (a lead already stored
 * is stored once). Logs hold ids only.
 */
export async function handleMetaLeadWebhook(
  request: Request,
  overrides: MetaWebhookOverrides = {},
): Promise<Response> {
  const requestId = readRequestId(request.headers) ?? crypto.randomUUID();
  const log = logger.child({ requestId, route: "meta-leads" });
  const settings = overrides.settings ?? settingsFromEnv();
  if (!settings.appSecret || !settings.accessToken) {
    log.warn("meta lead refused: app secret or token not configured");
    return Response.json({ error: "unavailable" }, { status: 503, headers: noStore });
  }
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > BODY_LIMIT)
    return Response.json({ error: "too large" }, { status: 413, headers: noStore });
  const rawBody = await request.text();
  if (rawBody.length > BODY_LIMIT) {
    return Response.json({ error: "too large" }, { status: 413, headers: noStore });
  }
  if (!signatureMatches(rawBody, request.headers.get("x-hub-signature-256"), settings.appSecret)) {
    log.warn("meta lead refused: signature missing or wrong");
    return Response.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  }
  const notices = parseMetaNotices(rawBody);
  if (notices === null) {
    log.warn("meta lead refused: body not readable");
    return Response.json({ error: "bad request" }, { status: 400, headers: noStore });
  }

  const reader =
    overrides.reader ??
    createGraphLeadReader({ accessToken: settings.accessToken, appSecret: settings.appSecret });
  let retry = false;
  for (const notice of notices) {
    try {
      const lead = await reader.read(notice.leadId);
      const adLead = metaLeadToAdLead(lead, notice);
      const store = overrides.store ?? createAdLeadStore(requestId);
      const inboxId = await store.record(adLead);
      log.info("meta lead received", {
        leadId: notice.leadId,
        formId: adLead.formId,
        inboxId,
        repeated: inboxId === null,
        test: adLead.isTest,
        complete: adLead.phone !== null && adLead.name !== null,
      });
    } catch (error) {
      if (error instanceof MetaLeadReadError && error.failure === "not_found") {
        log.warn("meta lead skipped: graph has no such lead", { leadId: notice.leadId });
        continue;
      }
      retry = true;
      const failure = error instanceof MetaLeadReadError ? error.failure : "store";
      log.error("meta lead not stored", { leadId: notice.leadId, failure, error });
      await reportError(error, { source: "handler", requestId, route: "meta-leads" });
    }
  }
  if (retry) return Response.json({ error: "try again" }, { status: 503, headers: noStore });
  return Response.json({}, { headers: noStore });
}

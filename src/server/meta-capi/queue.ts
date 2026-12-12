import type { Logger } from "../logger";
import type { ErrorContext } from "../observability";
import { buildServerEvent } from "./payload";
import {
  MetaCapiError,
  type MetaConversionsClient,
  type MetaRequestFacts,
  type MetaServerEventInput,
} from "./types";

/**
 * When the server sends a Lead or Schedule to Meta (ADR-245). The visitor's cookie answer lives in their browser
 * (`features/analytics/consent.ts`), so the form says it with the send: `adsConsent: true` only after Accept. The
 * server sends only then. No answer, Reject, a missing flag or anything but `true` sends nothing and reads nothing;
 * an `_fbp` cookie alone is never taken as consent, because it can outlive a later Reject.
 *
 * It never slows down or breaks the form: everything after the consent check runs inside `after()`, once the visitor
 * has their answer, and a Meta failure is logged and reported to the error tracker here (the action's own error
 * handling has already finished by then), never shown to the visitor.
 */

export interface MetaConversionRequest extends MetaServerEventInput {
  /** The visitor's answer as the form sent it. Only `true` sends. */
  consent: unknown;
  requestId: string;
  /** The action that confirmed the send, for the log and the error tracker. */
  route: string;
}

interface MetaConversionConfig {
  pixelId: string;
  accessToken: string;
  testEventCode?: string | undefined;
}

export interface MetaConversionDeps {
  /** The Pixel id and the token, or null when either is unset (dev, preview, CI): then nothing happens. */
  config(): MetaConversionConfig | null;
  /** Reads the request's headers and cookies. Called during the request, before the answer. */
  readRequest(): Promise<MetaRequestFacts>;
  /** Next's `after()`: runs the work once the answer has gone. */
  after(work: () => Promise<void>): void;
  client(config: MetaConversionConfig): MetaConversionsClient;
  siteUrl: string;
  now(): Date;
  log: Logger;
  reportError(error: unknown, context: ErrorContext): Promise<void>;
}

/** Only an explicit `true` is consent. */
const hasAdsConsent = (value: unknown): value is true => value === true;

/** Hands one event to Meta after the answer. Never throws, never waits for Meta. */
export async function queueMetaConversion(
  request: MetaConversionRequest,
  deps: MetaConversionDeps,
): Promise<void> {
  if (!hasAdsConsent(request.consent)) return;
  const fields = { requestId: request.requestId, route: request.route, event: request.eventName };
  try {
    const config = deps.config();
    if (!config) return;
    const facts = await deps.readRequest();
    const event = buildServerEvent(request, facts, { siteUrl: deps.siteUrl, now: deps.now() });
    if (!event) {
      deps.log.info("meta capi skipped: no user agent", fields);
      return;
    }
    deps.after(async () => {
      try {
        await deps.client(config).send(event);
        deps.log.info("meta capi sent", fields);
      } catch (error) {
        deps.log.error("meta capi send failed", {
          ...fields,
          reason: error instanceof MetaCapiError ? error.reason : "unknown",
          detail: error instanceof MetaCapiError ? error.message : undefined,
        });
        try {
          await deps.reportError(error, {
            source: "action",
            requestId: request.requestId,
            route: `${request.route}:meta-capi`,
            errorCode:
              error instanceof MetaCapiError
                ? `META_CAPI_${error.reason.toUpperCase()}`
                : "META_CAPI",
          });
        } catch {
          // Reporting must never become a second failure.
        }
      }
    });
  } catch (error) {
    // Reading the request or scheduling failed: the enquiry is already stored and its answer must not change.
    deps.log.warn("meta capi not queued", {
      ...fields,
      error: error instanceof Error ? error.name : "unknown",
    });
  }
}

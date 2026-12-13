import { isIP } from "node:net";
import type {
  MetaCustomData,
  MetaRequestFacts,
  MetaServerEvent,
  MetaServerEventInput,
  MetaUserData,
} from "./types";

/**
 * Builds the one server event Meta gets (ADR-245). Pure, so a test can check every key. Only these leave our server:
 * the event's name, time and id, "website", the page's address without its query, what the content was (type and,
 * when the browser sends one, its public id), and the browser's address, user agent and the Pixel's own `_fbp` and
 * `_fbc` cookies. Nothing a visitor typed (name, phone, email, message, chat words) is ever an input here.
 */

/** The Pixel's cookies: `fb.{index}.{time in ms}.{random or click id}`. Anything else is not sent. */
const PIXEL_COOKIE = /^fb\.[0-9]\.[0-9]{10,16}\.[A-Za-z0-9_.-]{1,400}$/;
/** A user agent longer than this is cut; an empty one means the event is not sent (Meta requires it). */
const USER_AGENT_MAX = 512;
const LOOPBACK = new Set(["127.0.0.1", "::1"]);
/** The ids the browser sends: a home's short id or a project's slug. */
const CONTENT_ID = /^[a-z0-9-]{1,120}$/;

export function pixelCookie(value: string | null | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return PIXEL_COOKIE.test(trimmed) ? trimmed : undefined;
}

/** A real public address, or nothing (local work has only the loopback address). */
export function clientAddress(value: string | null | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (isIP(trimmed) === 0 || LOOPBACK.has(trimmed)) return undefined;
  return trimmed;
}

/**
 * The page the event happened on: the Referer's origin and path when it is our own site, never its query or hash
 * (the chat page's address can hold the visitor's question). Anything else gives the site's home address.
 */
export function eventSourceUrl(referer: string | null | undefined, siteUrl: string): string {
  const site = new URL(siteUrl);
  if (typeof referer === "string" && referer !== "") {
    try {
      const page = new URL(referer);
      if (page.origin === site.origin) return `${page.origin}${page.pathname}`;
    } catch {
      // Not an address: fall through to the home address.
    }
  }
  return `${site.origin}/`;
}

/** The event, or null when it cannot be sent (no user agent: Meta refuses a website event without one). */
export function buildServerEvent(
  input: MetaServerEventInput,
  request: MetaRequestFacts,
  options: { siteUrl: string; now: Date },
): MetaServerEvent | null {
  const userAgent = request.userAgent?.trim().slice(0, USER_AGENT_MAX);
  if (!userAgent) return null;

  const userData: MetaUserData = { client_user_agent: userAgent };
  const ip = clientAddress(request.ip);
  if (ip) userData.client_ip_address = ip;
  const fbp = pixelCookie(request.fbp);
  if (fbp) userData.fbp = fbp;
  const fbc = pixelCookie(request.fbc);
  if (fbc) userData.fbc = fbc;

  const customData: MetaCustomData = { content_type: input.contentType };
  if (input.contentId && CONTENT_ID.test(input.contentId))
    customData.content_ids = [input.contentId];

  return {
    event_name: input.eventName,
    event_time: Math.floor(options.now.getTime() / 1000),
    event_id: input.eventId,
    action_source: "website",
    event_source_url: eventSourceUrl(request.referer, options.siteUrl),
    user_data: userData,
    custom_data: customData,
  };
}

import { describe, expect, it } from "vitest";
import { buildServerEvent, clientAddress, eventSourceUrl, pixelCookie } from "../payload";
import type { MetaRequestFacts } from "../types";

const KEY = "00000000-0000-4000-8000-000000000001";
const SITE = "https://findsprop.test";
const NOW = new Date("2026-12-12T10:00:00.500Z");
const UA = "Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile";
const FBP = "fb.1.1765530000000.1234567890";
const FBC = "fb.1.1765530000000.IwAR0abcDEF_ghi-jkl";

const request = (overrides: Partial<MetaRequestFacts> = {}): MetaRequestFacts => ({
  referer: `${SITE}/en/resale-and-rent/two-bhk-adyar-k3x9a2bd?from=search#photos`,
  ip: "203.0.113.7",
  userAgent: UA,
  fbp: FBP,
  fbc: FBC,
  ...overrides,
});

describe("UT-meta-capi-payload: the server event Meta gets (ADR-245)", () => {
  it("builds a Lead with the form's key as event_id, website as the source and the browser's custom data", () => {
    const event = buildServerEvent(
      { eventName: "Lead", eventId: KEY, contentType: "property", contentId: "k3x9a2bd" },
      request(),
      { siteUrl: SITE, now: NOW },
    );
    expect(event).toEqual({
      event_name: "Lead",
      event_time: 1797069600,
      event_id: KEY,
      action_source: "website",
      event_source_url: `${SITE}/en/resale-and-rent/two-bhk-adyar-k3x9a2bd`,
      user_data: {
        client_user_agent: UA,
        client_ip_address: "203.0.113.7",
        fbp: FBP,
        fbc: FBC,
      },
      custom_data: { content_type: "property", content_ids: ["k3x9a2bd"] },
    });
  });

  it("sends a Schedule for a project with no id when the browser has none (the chat's card)", () => {
    const event = buildServerEvent(
      { eventName: "Schedule", eventId: KEY, contentType: "project" },
      request({ fbp: null, fbc: null }),
      { siteUrl: SITE, now: NOW },
    );
    expect(event?.event_name).toBe("Schedule");
    expect(event?.custom_data).toEqual({ content_type: "project" });
    expect(event?.user_data).toEqual({ client_user_agent: UA, client_ip_address: "203.0.113.7" });
  });

  it("holds only the four allowed user keys: no email, phone, name or anything hashed", () => {
    const event = buildServerEvent(
      { eventName: "Lead", eventId: KEY, contentType: "project", contentId: "kadal-vista" },
      request(),
      { siteUrl: SITE, now: NOW },
    );
    expect(Object.keys(event?.user_data ?? {}).sort()).toEqual(
      ["client_ip_address", "client_user_agent", "fbc", "fbp"].sort(),
    );
    expect(Object.keys(event ?? {}).sort()).toEqual(
      [
        "action_source",
        "custom_data",
        "event_id",
        "event_name",
        "event_source_url",
        "event_time",
        "user_data",
      ].sort(),
    );
    for (const key of ["em", "ph", "fn", "ln", "external_id"]) {
      expect(event?.user_data).not.toHaveProperty(key);
    }
  });

  it("sends nothing without a user agent (Meta requires it for a website event)", () => {
    const input = { eventName: "Lead" as const, eventId: KEY, contentType: "property" as const };
    expect(buildServerEvent(input, request({ userAgent: null }), { siteUrl: SITE, now: NOW })).toBe(
      null,
    );
    expect(buildServerEvent(input, request({ userAgent: "  " }), { siteUrl: SITE, now: NOW })).toBe(
      null,
    );
  });

  it("drops an id that is not a short id or a slug", () => {
    const event = buildServerEvent(
      { eventName: "Lead", eventId: KEY, contentType: "property", contentId: "Priya Raman" },
      request(),
      { siteUrl: SITE, now: NOW },
    );
    expect(event?.custom_data).toEqual({ content_type: "property" });
  });
});

describe("UT-meta-capi-payload: what is read from the request", () => {
  it("keeps the page's origin and path only, never its query (the chat's address can hold the question)", () => {
    expect(eventSourceUrl(`${SITE}/en/ai-search?q=3bhk%20near%20my%20office`, SITE)).toBe(
      `${SITE}/en/ai-search`,
    );
  });

  it("uses the site's home address for a missing, broken or foreign Referer", () => {
    expect(eventSourceUrl(null, SITE)).toBe(`${SITE}/`);
    expect(eventSourceUrl("not an address", SITE)).toBe(`${SITE}/`);
    expect(eventSourceUrl("https://elsewhere.test/page", SITE)).toBe(`${SITE}/`);
  });

  it("takes the Pixel's cookies only in Meta's shape", () => {
    expect(pixelCookie(FBP)).toBe(FBP);
    expect(pixelCookie(FBC)).toBe(FBC);
    expect(pixelCookie("fb.1.123.abc")).toBeUndefined();
    expect(pixelCookie("priya@example.test")).toBeUndefined();
    expect(pixelCookie(null)).toBeUndefined();
  });

  it("takes a real address only, never the local stand-in", () => {
    expect(clientAddress("203.0.113.7")).toBe("203.0.113.7");
    expect(clientAddress("2001:db8::1")).toBe("2001:db8::1");
    expect(clientAddress("127.0.0.1")).toBeUndefined();
    expect(clientAddress("::1")).toBeUndefined();
    expect(clientAddress("not-an-ip")).toBeUndefined();
  });
});

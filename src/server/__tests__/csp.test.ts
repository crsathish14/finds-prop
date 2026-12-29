import { describe, expect, it } from "vitest";
import {
  buildContentSecurityPolicy,
  contentSecurityPolicyHeader,
  errorTrackingOriginOf,
} from "../csp";

/**
 * S8-T05 part 3 (ADR-129, DEC-37): the policy of every environment is pinned here, so loosening it
 * is a visible change in review (R-SEC-06). proxy.ts only chooses the settings and sends the value.
 */
const PRODUCTION = { development: false, localSupabase: false, previewToolbar: false };

function directive(policy: string, name: string): string[] {
  const found = policy.split("; ").find((part) => part.startsWith(`${name} `));
  if (!found) throw new Error(`no ${name} directive`);
  return found.slice(name.length + 1).split(" ");
}

describe("UT-csp: the production policy", () => {
  const policy = buildContentSecurityPolicy(PRODUCTION);

  it("denies framing, plugins, a changed base address and a form sent elsewhere", () => {
    expect(directive(policy, "frame-ancestors")).toEqual(["'none'"]);
    expect(directive(policy, "object-src")).toEqual(["'none'"]);
    expect(directive(policy, "base-uri")).toEqual(["'self'"]);
    expect(directive(policy, "form-action")).toEqual(["'self'"]);
    expect(directive(policy, "default-src")).toEqual(["'self'"]);
  });

  it("lets script come from us and Cloudflare Turnstile only, never from eval", () => {
    expect(directive(policy, "script-src")).toEqual([
      "'self'",
      "'unsafe-inline'",
      "https://challenges.cloudflare.com",
    ]);
    expect(directive(policy, "frame-src")).toEqual(["https://challenges.cloudflare.com"]);
  });

  it("lets a worker of our own site run and no other, which is all the brochure shrinking needs (ADR-258)", () => {
    // pdf.js runs in a worker file the build writes on our own site. With no worker-src or child-src the browser falls
    // back to script-src, which allows 'self': no change was made for it. A blob: worker and WebAssembly stay refused.
    expect(policy).not.toMatch(/worker-src|child-src/u);
    const scripts = directive(policy, "script-src");
    expect(scripts).toContain("'self'");
    expect(scripts).not.toContain("blob:");
    expect(scripts).not.toContain("'wasm-unsafe-eval'");
    expect(scripts).not.toContain("'unsafe-eval'");
  });

  it("lets pictures and calls go to our project's Supabase and nowhere else", () => {
    expect(directive(policy, "img-src")).toEqual([
      "'self'",
      "data:",
      "blob:",
      "https://*.supabase.co",
    ]);
    expect(directive(policy, "connect-src")).toEqual([
      "'self'",
      "https://*.supabase.co",
      "wss://*.supabase.co",
    ]);
  });

  it("does not mention the local stack, the preview toolbar or a bare wildcard", () => {
    expect(policy).not.toContain("127.0.0.1");
    expect(policy).not.toContain("vercel");
    expect(policy).not.toContain("unsafe-eval");
    for (const part of policy.split("; ")) {
      expect(part.split(" ").slice(1)).not.toContain("*");
      expect(part.split(" ").slice(1)).not.toContain("http:");
      expect(part.split(" ").slice(1)).not.toContain("https:");
    }
  });
});

describe("UT-csp: what each environment adds", () => {
  it("lets only the local environment reach the local Supabase stack", () => {
    const policy = buildContentSecurityPolicy({ ...PRODUCTION, localSupabase: true });
    expect(directive(policy, "connect-src")).toEqual(
      expect.arrayContaining(["http://127.0.0.1:54321", "ws://127.0.0.1:54321"]),
    );
    expect(directive(policy, "img-src")).toContain("http://127.0.0.1:54321");
  });

  it("lets a preview load Vercel's toolbar and nothing else changes", () => {
    const preview = buildContentSecurityPolicy({ ...PRODUCTION, previewToolbar: true });
    for (const name of ["script-src", "style-src", "frame-src", "connect-src", "font-src"]) {
      expect(directive(preview, name)).toContain("https://vercel.live");
    }
    expect(directive(preview, "connect-src")).toContain("wss://ws-us3.pusher.com");
    expect(directive(preview, "frame-ancestors")).toEqual(["'none'"]);
    expect(preview).not.toContain("unsafe-eval");
  });

  it("lets the browser send error reports to the tracker's address and nowhere else", () => {
    const withTracker = buildContentSecurityPolicy({
      ...PRODUCTION,
      errorTrackingOrigin: "https://o1.ingest.de.sentry.io",
    });
    expect(directive(withTracker, "connect-src")).toEqual([
      "'self'",
      "https://*.supabase.co",
      "wss://*.supabase.co",
      "https://o1.ingest.de.sentry.io",
    ]);
    for (const name of ["script-src", "img-src", "frame-src", "default-src"]) {
      expect(directive(withTracker, name)).not.toContain("https://o1.ingest.de.sentry.io");
    }
    expect(buildContentSecurityPolicy(PRODUCTION)).not.toContain("sentry");
  });

  it("allows eval under next dev only", () => {
    const dev = buildContentSecurityPolicy({ ...PRODUCTION, development: true });
    expect(directive(dev, "script-src")).toContain("'unsafe-eval'");
    expect(buildContentSecurityPolicy(PRODUCTION)).not.toContain("'unsafe-eval'");
  });
});

describe("UT-csp: the header", () => {
  it("is enforced in a production build and report-only under next dev", () => {
    expect(contentSecurityPolicyHeader({ ...PRODUCTION, productionBuild: true }).name).toBe(
      "Content-Security-Policy",
    );
    expect(
      contentSecurityPolicyHeader({ ...PRODUCTION, development: true, productionBuild: false })
        .name,
    ).toBe("Content-Security-Policy-Report-Only");
  });
});

describe("UT-csp: the error tracker's origin", () => {
  it("is the host of an https address on Sentry's own domain", () => {
    expect(errorTrackingOriginOf("https://key@o1.ingest.de.sentry.io/2")).toBe(
      "https://o1.ingest.de.sentry.io",
    );
    expect(errorTrackingOriginOf("https://key@o1.ingest.sentry.io/2")).toBe(
      "https://o1.ingest.sentry.io",
    );
  });

  it("is nothing for a missing, malformed, plain-http or foreign address", () => {
    expect(errorTrackingOriginOf(undefined)).toBeUndefined();
    expect(errorTrackingOriginOf("not a url")).toBeUndefined();
    expect(errorTrackingOriginOf("http://key@o1.ingest.sentry.io/2")).toBeUndefined();
    expect(errorTrackingOriginOf("https://key@evil.example.com/2")).toBeUndefined();
    expect(errorTrackingOriginOf("https://key@sentry.io.evil.example.com/2")).toBeUndefined();
    expect(errorTrackingOriginOf("https://key@notsentry.io/2")).toBeUndefined();
  });
});

describe("UT-csp: Google Analytics (ADR-230)", () => {
  const withAnalytics = buildContentSecurityPolicy({ ...PRODUCTION, analytics: true });
  const without = buildContentSecurityPolicy(PRODUCTION);

  it("adds Google's tag and collection hosts only when a measurement id is set", () => {
    expect(directive(withAnalytics, "script-src")).toEqual([
      "'self'",
      "'unsafe-inline'",
      "https://challenges.cloudflare.com",
      "https://*.googletagmanager.com",
    ]);
    expect(directive(withAnalytics, "connect-src")).toEqual([
      "'self'",
      "https://*.supabase.co",
      "wss://*.supabase.co",
      "https://*.google-analytics.com",
      "https://*.analytics.google.com",
      "https://*.googletagmanager.com",
    ]);
    expect(directive(withAnalytics, "img-src")).toContain("https://*.google-analytics.com");
    expect(directive(withAnalytics, "frame-src")).toEqual(["https://challenges.cloudflare.com"]);
    expect(without).not.toContain("google");
  });
});

describe("UT-csp: the Meta Pixel (ADR-243)", () => {
  const withPixel = buildContentSecurityPolicy({ ...PRODUCTION, metaPixel: true });
  const without = buildContentSecurityPolicy(PRODUCTION);

  it("adds Meta's script host and its reporting host only when a Pixel id is set", () => {
    expect(directive(withPixel, "script-src")).toEqual([
      "'self'",
      "'unsafe-inline'",
      "https://challenges.cloudflare.com",
      "https://connect.facebook.net",
    ]);
    expect(directive(withPixel, "connect-src")).toEqual([
      "'self'",
      "https://*.supabase.co",
      "wss://*.supabase.co",
      "https://www.facebook.com",
    ]);
    expect(directive(withPixel, "img-src")).toContain("https://www.facebook.com");
    expect(directive(withPixel, "frame-src")).toEqual(["https://challenges.cloudflare.com"]);
    expect(without).not.toContain("facebook");
  });

  it("names exact hosts, never a Facebook wildcard", () => {
    expect(withPixel).not.toContain("*.facebook");
    expect(withPixel).not.toContain("*.facebook.net");
  });

  it("sits next to Google Analytics when both ids are set", () => {
    const both = buildContentSecurityPolicy({ ...PRODUCTION, analytics: true, metaPixel: true });
    expect(directive(both, "script-src")).toEqual([
      "'self'",
      "'unsafe-inline'",
      "https://challenges.cloudflare.com",
      "https://*.googletagmanager.com",
      "https://connect.facebook.net",
    ]);
  });
});

describe("UT-csp: Microsoft Clarity (owner decision, 15 Dec 2026)", () => {
  const clarityHosts = ["https://www.clarity.ms", "https://*.clarity.ms", "https://c.bing.com"];
  const withClarity = buildContentSecurityPolicy({ ...PRODUCTION, clarity: true });

  it("adds Clarity's hosts to script, picture and connection sources only when a project id is set", () => {
    expect(directive(withClarity, "script-src")).toEqual([
      "'self'",
      "'unsafe-inline'",
      "https://challenges.cloudflare.com",
      ...clarityHosts,
    ]);
    expect(directive(withClarity, "connect-src")).toEqual([
      "'self'",
      "https://*.supabase.co",
      "wss://*.supabase.co",
      ...clarityHosts,
    ]);
    expect(directive(withClarity, "img-src")).toEqual([
      "'self'",
      "data:",
      "blob:",
      "https://*.supabase.co",
      ...clarityHosts,
    ]);
    expect(directive(withClarity, "frame-src")).toEqual(["https://challenges.cloudflare.com"]);
    const without = buildContentSecurityPolicy(PRODUCTION);
    expect(without).not.toContain("clarity");
    expect(without).not.toContain("bing");
  });

  it("keeps Clarity and Google Analytics as separate additions", () => {
    const both = buildContentSecurityPolicy({ ...PRODUCTION, analytics: true, clarity: true });
    expect(directive(both, "script-src")).toEqual([
      "'self'",
      "'unsafe-inline'",
      "https://challenges.cloudflare.com",
      "https://*.googletagmanager.com",
      ...clarityHosts,
    ]);
    expect(directive(both, "img-src")).toEqual(
      expect.arrayContaining(["https://*.google-analytics.com", ...clarityHosts]),
    );
  });
});

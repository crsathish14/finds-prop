import { describe, expect, it } from "vitest";
import { parsePublicEnv } from "@/lib/public-env";
import { isDesignLabEnabled, parseServerEnv } from "@/server/env";

describe("UT-env: the Design Lab switch (ADR-020)", () => {
  it.each([
    [{}, false],
    [{ DESIGN_LAB: "1" }, true],
    [{ DESIGN_LAB: "1", APP_ENV: "dev" }, true],
    [{ DESIGN_LAB: "1", APP_ENV: "staging" }, true],
    [{ DESIGN_LAB: "1", APP_ENV: "production" }, false],
    [{ DESIGN_LAB: "0", APP_ENV: "dev" }, false],
  ])("%j gives %s", (settings, expected) => {
    expect(isDesignLabEnabled(parseServerEnv(settings))).toBe(expected);
  });
});

describe("UT-env: AI_REASONING_EFFORT", () => {
  it("is optional and blank counts as unset", () => {
    expect(parseServerEnv({}).AI_REASONING_EFFORT).toBeUndefined();
    expect(parseServerEnv({ AI_REASONING_EFFORT: "" }).AI_REASONING_EFFORT).toBeUndefined();
  });
  it.each(["none", "minimal", "low", "medium", "high", "xhigh", "max"])("accepts %s", (level) => {
    expect(parseServerEnv({ AI_REASONING_EFFORT: level }).AI_REASONING_EFFORT).toBe(level);
  });
  it("fails the check for any other value, naming the variable", () => {
    expect(() => parseServerEnv({ AI_REASONING_EFFORT: "fast" })).toThrow(/AI_REASONING_EFFORT/);
  });
});

describe("UT-env: PLACES_DISABLED, the place search kill switch (ADR-131)", () => {
  it("is off by default", () => {
    expect(parseServerEnv({}).PLACES_DISABLED).toBe(false);
  });
  it.each([
    ["1", true],
    ["true", true],
    ["0", false],
  ])("reads %s as %s", (value, expected) => {
    expect(parseServerEnv({ PLACES_DISABLED: value }).PLACES_DISABLED).toBe(expected);
  });
  it("fails the check for any other value, naming the variable", () => {
    expect(() => parseServerEnv({ PLACES_DISABLED: "yes" })).toThrow(/PLACES_DISABLED/);
  });
});

describe("UT-env: server environment", () => {
  it("applies safe defaults: local environment, every flag off", () => {
    const env = parseServerEnv({});
    expect(env.APP_ENV).toBe("local");
    expect(env.FLAG_AI_SEARCH).toBe(false);
    expect(env.FLAG_AI_PLACE_SEARCH).toBe(false);
    expect(env.FLAG_MAP_VIEW).toBe(false);
    expect(env.FLAG_PG_LISTINGS).toBe(false);
    expect(env.FLAG_CUSTOMER_EMAIL).toBe(false);
    expect(env.DESIGN_LAB).toBe(false);
  });

  it("turns flags on only for 1 or true", () => {
    expect(parseServerEnv({ FLAG_MAP_VIEW: "1" }).FLAG_MAP_VIEW).toBe(true);
    expect(parseServerEnv({ FLAG_MAP_VIEW: "true" }).FLAG_MAP_VIEW).toBe(true);
    expect(parseServerEnv({ FLAG_MAP_VIEW: "0" }).FLAG_MAP_VIEW).toBe(false);
    expect(parseServerEnv({ FLAG_AI_PLACE_SEARCH: "1" }).FLAG_AI_PLACE_SEARCH).toBe(true);
    expect(() => parseServerEnv({ FLAG_MAP_VIEW: "yes" })).toThrow(/FLAG_MAP_VIEW/);
  });

  it("treats a blank value as not provided", () => {
    expect(
      parseServerEnv({ SUPABASE_SERVICE_ROLE_KEY: "" }).SUPABASE_SERVICE_ROLE_KEY,
    ).toBeUndefined();
  });

  it("rejects an unknown environment name and names the variable, never its value", () => {
    const secret = "do-not-print-this-value";
    expect(() => parseServerEnv({ APP_ENV: secret })).toThrow(/APP_ENV/);
    try {
      parseServerEnv({ APP_ENV: secret });
    } catch (error) {
      expect(String(error)).not.toContain(secret);
    }
  });

  it("requires a long enough rate-limit secret when one is given", () => {
    expect(() => parseServerEnv({ RATE_LIMIT_HMAC_SECRET: "short" })).toThrow(
      /RATE_LIMIT_HMAC_SECRET/,
    );
    expect(
      parseServerEnv({ RATE_LIMIT_HMAC_SECRET: "x".repeat(32) }).RATE_LIMIT_HMAC_SECRET,
    ).toHaveLength(32);
  });
});

describe("UT-env: public environment", () => {
  const valid = {
    NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "placeholder",
  };

  it("accepts the required variables and leaves optional ones undefined", () => {
    const env = parsePublicEnv(valid);
    expect(env.NEXT_PUBLIC_SITE_URL).toBe("http://localhost:3000");
    expect(env.NEXT_PUBLIC_TURNSTILE_SITE_KEY).toBeUndefined();
  });

  it("fails fast listing the missing or malformed names", () => {
    expect(() => parsePublicEnv({ ...valid, NEXT_PUBLIC_SUPABASE_URL: "not a url" })).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL/,
    );
    expect(() => parsePublicEnv({})).toThrow(
      /NEXT_PUBLIC_SITE_URL.*NEXT_PUBLIC_SUPABASE_URL.*NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/,
    );
  });

  it("never echoes a bad value", () => {
    try {
      parsePublicEnv({ ...valid, NEXT_PUBLIC_SITE_URL: "bad value with spaces" });
    } catch (error) {
      expect(String(error)).not.toContain("bad value with spaces");
    }
  });
});

describe("UT-env: enquiry mail settings (ADR-181)", () => {
  it("has no key by default, the findsprop addresses and no allowlist", () => {
    const parsed = parseServerEnv({});
    expect(parsed.RESEND_API_KEY).toBeUndefined();
    expect(parsed.MAIL_FROM).toBe("no-reply@findsprop.com");
    expect(parsed.MAIL_REPLY_TO).toBe("support@findsprop.com");
    expect(parsed.MAIL_DEV_ALLOWLIST).toBeUndefined();
  });
  it("counts blank values as unset, as the example file leaves them", () => {
    const parsed = parseServerEnv({ RESEND_API_KEY: "", MAIL_FROM: "", MAIL_DEV_ALLOWLIST: "" });
    expect(parsed.RESEND_API_KEY).toBeUndefined();
    expect(parsed.MAIL_FROM).toBe("no-reply@findsprop.com");
    expect(parsed.MAIL_DEV_ALLOWLIST).toBeUndefined();
  });
  it("reads the settings it is given", () => {
    const parsed = parseServerEnv({
      RESEND_API_KEY: "fake-resend-key-for-tests",
      MAIL_FROM: "hello@mail.example.test",
      MAIL_REPLY_TO: "help@mail.example.test",
      MAIL_DEV_ALLOWLIST: "tester@example.test",
    });
    expect(parsed.RESEND_API_KEY).toBe("fake-resend-key-for-tests");
    expect(parsed.MAIL_FROM).toBe("hello@mail.example.test");
    expect(parsed.MAIL_REPLY_TO).toBe("help@mail.example.test");
    expect(parsed.MAIL_DEV_ALLOWLIST).toBe("tester@example.test");
  });
  it("fails the check for a sender that is not an address, naming the variable", () => {
    expect(() => parseServerEnv({ MAIL_FROM: "not an address" })).toThrow(/MAIL_FROM/);
  });
});

describe("UT-env: Meta Conversions API (ADR-245)", () => {
  it("is off by default: no token, no test code", () => {
    const env = parseServerEnv({});
    expect(env.META_CAPI_ACCESS_TOKEN).toBeUndefined();
    expect(env.META_CAPI_TEST_EVENT_CODE).toBeUndefined();
    expect(parseServerEnv({ META_CAPI_ACCESS_TOKEN: "" }).META_CAPI_ACCESS_TOKEN).toBeUndefined();
  });

  it("takes a token and a test code, and refuses a short token without printing it", () => {
    const token = "test-capi-token-not-real-0123456789";
    const env = parseServerEnv({
      META_CAPI_ACCESS_TOKEN: token,
      META_CAPI_TEST_EVENT_CODE: "TEST12345",
    });
    expect(env.META_CAPI_ACCESS_TOKEN).toBe(token);
    expect(env.META_CAPI_TEST_EVENT_CODE).toBe("TEST12345");
    expect(() => parseServerEnv({ META_CAPI_ACCESS_TOKEN: "short" })).toThrow(
      /META_CAPI_ACCESS_TOKEN/,
    );
    try {
      parseServerEnv({ META_CAPI_ACCESS_TOKEN: "short" });
    } catch (error) {
      expect(String(error)).not.toContain("short");
    }
  });

  it("refuses a test code that is not letters and digits", () => {
    expect(() => parseServerEnv({ META_CAPI_TEST_EVENT_CODE: "TEST 1;" })).toThrow(
      /META_CAPI_TEST_EVENT_CODE/,
    );
  });
});

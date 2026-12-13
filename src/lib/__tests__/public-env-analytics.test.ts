import { describe, expect, it } from "vitest";
import { parsePublicEnv } from "../public-env";

const BASE = {
  NEXT_PUBLIC_SITE_URL: "https://findsprop.com",
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "fake-publishable-key",
};

describe("UT-env: the Google Analytics measurement id (ADR-230)", () => {
  it("is optional, and blank means not set", () => {
    expect(parsePublicEnv(BASE).NEXT_PUBLIC_GA_MEASUREMENT_ID).toBeUndefined();
    expect(
      parsePublicEnv({ ...BASE, NEXT_PUBLIC_GA_MEASUREMENT_ID: "" }).NEXT_PUBLIC_GA_MEASUREMENT_ID,
    ).toBeUndefined();
  });

  it("takes a GA4 id and refuses a Tag Manager id", () => {
    expect(
      parsePublicEnv({ ...BASE, NEXT_PUBLIC_GA_MEASUREMENT_ID: "G-7RV7PQ211H" })
        .NEXT_PUBLIC_GA_MEASUREMENT_ID,
    ).toBe("G-7RV7PQ211H");
    expect(() =>
      parsePublicEnv({ ...BASE, NEXT_PUBLIC_GA_MEASUREMENT_ID: "GTM-5SVQQZSR" }),
    ).toThrow(/NEXT_PUBLIC_GA_MEASUREMENT_ID/);
  });
});

describe("UT-env: the Meta Pixel id (ADR-243)", () => {
  it("is optional, and blank means not set", () => {
    expect(parsePublicEnv(BASE).NEXT_PUBLIC_META_PIXEL_ID).toBeUndefined();
    expect(
      parsePublicEnv({ ...BASE, NEXT_PUBLIC_META_PIXEL_ID: "" }).NEXT_PUBLIC_META_PIXEL_ID,
    ).toBeUndefined();
  });

  it("takes digits only", () => {
    expect(
      parsePublicEnv({ ...BASE, NEXT_PUBLIC_META_PIXEL_ID: "29733642186261131" })
        .NEXT_PUBLIC_META_PIXEL_ID,
    ).toBe("29733642186261131");
    expect(() =>
      parsePublicEnv({ ...BASE, NEXT_PUBLIC_META_PIXEL_ID: "fb-29733642186261131" }),
    ).toThrow(/NEXT_PUBLIC_META_PIXEL_ID/);
  });
});

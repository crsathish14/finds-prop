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

describe("UT-env: the Microsoft Clarity project id (owner decision, 15 Dec 2026)", () => {
  it("is optional, and blank means not set", () => {
    expect(parsePublicEnv(BASE).NEXT_PUBLIC_CLARITY_PROJECT_ID).toBeUndefined();
    expect(
      parsePublicEnv({ ...BASE, NEXT_PUBLIC_CLARITY_PROJECT_ID: "" })
        .NEXT_PUBLIC_CLARITY_PROJECT_ID,
    ).toBeUndefined();
  });

  it("takes an id of 8 to 16 lowercase letters or digits", () => {
    for (const good of ["zpu9nje40l", "abcdefgh", "a1b2c3d4e5f6g7h8"]) {
      expect(
        parsePublicEnv({ ...BASE, NEXT_PUBLIC_CLARITY_PROJECT_ID: good })
          .NEXT_PUBLIC_CLARITY_PROJECT_ID,
      ).toBe(good);
    }
  });

  it("ignores an id in the wrong shape instead of breaking the build", () => {
    const badIds = [
      "ZPU9NJE40L",
      "zpu9nje",
      "abcdefghijklmnopq",
      "zpu9-je40l",
      "zpu9nje40l'+alert(1)+'",
      "G-7RV7PQ211H",
    ];
    for (const bad of badIds) {
      expect(() => parsePublicEnv({ ...BASE, NEXT_PUBLIC_CLARITY_PROJECT_ID: bad })).not.toThrow();
      expect(
        parsePublicEnv({ ...BASE, NEXT_PUBLIC_CLARITY_PROJECT_ID: bad })
          .NEXT_PUBLIC_CLARITY_PROJECT_ID,
      ).toBeUndefined();
    }
  });
});

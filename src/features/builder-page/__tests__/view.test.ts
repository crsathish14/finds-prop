import { describe, expect, it } from "vitest";
import { builderLogo, builderPath, builderWebsite, isBuilderId, yearsInBusiness } from "../view";

const BUILDER = "00000000-0000-4000-b000-0000000000f1";

describe("builder page address", () => {
  it("is /builders/{id}", () => {
    expect(builderPath(BUILDER)).toBe(`/builders/${BUILDER}`);
  });

  it("accepts only a UUID as a builder's id", () => {
    expect(isBuilderId(BUILDER)).toBe(true);
    expect(isBuilderId(BUILDER.toUpperCase())).toBe(true);
    expect(isBuilderId("sunrise-builders")).toBe(false);
    expect(isBuilderId(`${BUILDER}x`)).toBe(false);
  });
});

describe("yearsInBusiness", () => {
  it("counts whole years since the year started", () => {
    expect(yearsInBusiness(2005, 2026)).toBe(21);
  });

  it("gives nothing when the year is missing or not in the past", () => {
    expect(yearsInBusiness(null, 2026)).toBeNull();
    expect(yearsInBusiness(2026, 2026)).toBeNull();
    expect(yearsInBusiness(2030, 2026)).toBeNull();
  });
});

describe("builderLogo", () => {
  const supabaseUrl = "https://project.example.test";

  it("uses the uploaded logo first", () => {
    expect(builderLogo({ logo_path: "sunrise/logo.png", logo_url: null }, supabaseUrl)).toContain(
      "sunrise/logo.png",
    );
  });

  it("falls back to an https link and refuses any other address", () => {
    expect(
      builderLogo({ logo_path: null, logo_url: "https://cdn.example.test/logo.png" }, supabaseUrl),
    ).toBe("https://cdn.example.test/logo.png");
    expect(
      builderLogo({ logo_path: null, logo_url: "http://cdn.example.test/logo.png" }, supabaseUrl),
    ).toBeNull();
    expect(builderLogo({ logo_path: null, logo_url: null }, supabaseUrl)).toBeNull();
  });
});

describe("builderWebsite", () => {
  it("gives an https address and nothing else", () => {
    expect(builderWebsite({ website: "https://sunrise.example.test" })).toBe(
      "https://sunrise.example.test",
    );
    expect(builderWebsite({ website: " https://sunrise.example.test " })).toBe(
      "https://sunrise.example.test",
    );
    expect(builderWebsite({ website: "http://sunrise.example.test" })).toBeNull();
    expect(builderWebsite({ website: "javascript:alert(1)" })).toBeNull();
    expect(builderWebsite({ website: null })).toBeNull();
  });
});

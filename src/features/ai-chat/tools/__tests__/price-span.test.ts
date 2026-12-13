import { describe, expect, it } from "vitest";
import { estimatedTotalText, fitsBudget, priceSpan } from "../project-facts";
import { TOOL_CONTEXT } from "./fixtures";

// UT-ai-price-span (ADR-246): a project priced per sq ft gets an estimated total from its rate and the sizes the
// builder gave, so it can meet a budget; the amounts are written only by src/lib/format.ts.

const SIZES = { areaMinSqft: 1200, areaMaxSqft: 2400 };
const sale = (price: number | null, priceType: "per_sqft" | "basic" | "all_inclusive" | null) => ({
  price,
  priceType,
  offerType: null,
});

describe("UT-ai-price-span: the totals a project compares by", () => {
  it("is one figure for a total price or a monthly rent", () => {
    expect(priceSpan(sale(7_800_000, "basic"), SIZES)).toEqual({
      low: 7_800_000,
      high: 7_800_000,
      estimate: null,
    });
    expect(
      priceSpan({ price: 28_000, priceType: "rent_per_month", offerType: "rent" }, undefined),
    ).toMatchObject({ low: 28_000, high: 28_000, estimate: null });
  });

  it("is rate × the smallest and the largest size for a rate per sq ft, marked an estimate", () => {
    expect(priceSpan(sale(4_500, "per_sqft"), SIZES)).toEqual({
      low: 5_400_000,
      high: 10_800_000,
      estimate: { areaMinSqft: 1200, areaMaxSqft: 2400, monthly: false },
    });
  });

  it("uses the one size given as both, and puts sizes typed the wrong way round in order", () => {
    expect(
      priceSpan(sale(4_500, "per_sqft"), { areaMinSqft: 1000, areaMaxSqft: null }),
    ).toMatchObject({ low: 4_500_000, high: 4_500_000 });
    expect(
      priceSpan(sale(4_500, "per_sqft"), { areaMinSqft: 2400, areaMaxSqft: 1200 }),
    ).toMatchObject({ low: 5_400_000, high: 10_800_000 });
  });

  it("has none with no size, no price, or a price type that does not fit the offer", () => {
    expect(priceSpan(sale(4_500, "per_sqft"), undefined)).toBeNull();
    expect(priceSpan(sale(4_500, "per_sqft"), { areaMinSqft: null, areaMaxSqft: null })).toBeNull();
    expect(priceSpan(sale(4_500, "per_sqft"), { areaMinSqft: 0, areaMaxSqft: 0 })).toBeNull();
    expect(priceSpan(sale(null, "basic"), SIZES)).toBeNull();
    expect(priceSpan({ price: 90, priceType: "per_sqft", offerType: "rent" }, SIZES)).toBeNull();
  });

  it("works out a rent per sq ft per month as monthly rents", () => {
    expect(
      priceSpan({ price: 90, priceType: "rent_per_sqft_month", offerType: "rent" }, SIZES),
    ).toEqual({
      low: 108_000,
      high: 216_000,
      estimate: { areaMinSqft: 1200, areaMaxSqft: 2400, monthly: true },
    });
  });
});

describe("UT-ai-price-span: the budget", () => {
  const span = { low: 5_400_000, high: 10_800_000, estimate: null };
  it("fits when the smallest is at or under the maximum and the largest at or over the minimum", () => {
    expect(fitsBudget(span, { minPrice: null, maxPrice: 5_400_000 })).toBe(true);
    expect(fitsBudget(span, { minPrice: null, maxPrice: 5_399_999 })).toBe(false);
    expect(fitsBudget(span, { minPrice: 10_800_000, maxPrice: null })).toBe(true);
    expect(fitsBudget(span, { minPrice: 10_800_001, maxPrice: null })).toBe(false);
  });

  it("lets everything fit with no budget, and nothing without a span when there is one", () => {
    expect(fitsBudget(null, { minPrice: null, maxPrice: null })).toBe(true);
    expect(fitsBudget(null, { minPrice: null, maxPrice: 900_000_000 })).toBe(false);
  });
});

describe("UT-ai-price-span: the estimate in words", () => {
  it("writes the totals and the sizes as the pages write money and areas", () => {
    expect(estimatedTotalText(priceSpan(sale(4_500, "per_sqft"), SIZES), TOOL_CONTEXT)).toBe(
      "about ₹54 L to ₹1.08 Cr for 1,200 sq.ft to 2,400 sq.ft",
    );
    expect(
      estimatedTotalText(
        priceSpan(sale(4_500, "per_sqft"), { areaMinSqft: 1000, areaMaxSqft: 1000 }),
        TOOL_CONTEXT,
      ),
    ).toBe("about ₹45 L for 1,000 sq.ft");
    expect(
      estimatedTotalText(
        priceSpan(
          { price: 90, priceType: "rent_per_sqft_month", offerType: "rent" },
          {
            areaMinSqft: 300,
            areaMaxSqft: 1000,
          },
        ),
        TOOL_CONTEXT,
      ),
    ).toBe("about ₹27,000 to ₹90,000 a month for 300 sq.ft to 1,000 sq.ft");
  });

  it("is null for a price the builder gave as a total", () => {
    expect(estimatedTotalText(priceSpan(sale(7_800_000, "basic"), SIZES), TOOL_CONTEXT)).toBeNull();
    expect(estimatedTotalText(null, TOOL_CONTEXT)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { backedRates, percentageFigures, rateKey } from "../rate-evidence";

// UT-ai-rate-evidence (ADR-248): a charge rate is backed only when a web, article or FAQ result of this message writes
// it as a percentage.

describe("UT-ai-rate-evidence: the rates a text writes", () => {
  it("reads a percent sign and the words per cent and percent", () => {
    expect([
      ...percentageFigures("Stamp duty 7%, registration 2 per cent, GST 5 percent, TDS 0.75 %."),
    ]).toEqual(["7", "2", "5", "0.75"]);
  });

  it("reads Tamil digits and writes 7.0 and 7 the same way", () => {
    expect(percentageFigures("௭%")).toEqual(new Set(["7"]));
    expect(rateKey(7.0)).toBe(rateKey(7));
    expect(rateKey(0.755)).toBe("0.76");
  });

  it("never takes a year, a price or a plain number for a rate", () => {
    expect(percentageFigures("As of 2026 a 2 BHK costs ₹54 L, 7 lines, 1,200 sq.ft")).toEqual(
      new Set(),
    );
  });

  it("does not read a digit stuck to a word as a rate", () => {
    expect(percentageFigures("code 12a7% and 12%")).toEqual(new Set(["12"]));
  });
});

describe("UT-ai-rate-evidence: the lookups that back a rate", () => {
  it("takes rates from the web search, the site's articles and its questions only", () => {
    const rates = backedRates([
      { tool: "search_web", content: '{"answer":"stamp duty is 7 per cent"}' },
      { tool: "search_content", content: '{"passage":"registration is 2%"}' },
      { tool: "get_content_item", content: '{"text":"GST 5%"}' },
      { tool: "get_property", content: '{"description":"only 1% booking"}' },
      { tool: "search_properties", content: '{"note":"9% off"}' },
    ]);
    expect([...rates].sort()).toEqual(["2", "5", "7"]);
  });

  it("backs nothing when no lookup ran", () => {
    expect(backedRates([])).toEqual(new Set());
  });
});

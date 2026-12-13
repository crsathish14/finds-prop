import { describe, expect, it, vi } from "vitest";
import {
  EMI_DEFAULT_DOWN_PAYMENT_PERCENT,
  EMI_DEFAULT_YEARS,
  EMI_EXAMPLE_ANNUAL_RATE_PERCENT,
} from "@/config/ai";
import messages from "@/i18n/messages/en.json";
import { TOOL_CONTEXT } from "./fixtures";

// UT-ai-tool-emi (ADR-128 section 5.2): `calculate_emi` over `src/lib/emi.ts`. It reads nothing, so there is
// nothing to stand in for; the figures are checked against sums worked out by hand.

vi.mock("@/server/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn() } }));

const { toPortableJsonSchema } = await import("@/server/ai");
const { runTool } = await import("../run");
const { calculateEmiInputSchema, calculateEmiTool } = await import("../calculate-emi");

/** Every field is required: "not given" is null. */
const NOTHING = {
  mode: "emi",
  priceRupees: null,
  loanAmountRupees: null,
  monthlyBudgetRupees: null,
  downPaymentPercent: null,
  annualRatePercent: null,
  years: null,
  percentCharges: null,
  fixedAmounts: null,
};

const calculate = (input: Record<string, unknown>) =>
  runTool(
    [calculateEmiTool],
    { name: "calculate_emi", input: { ...NOTHING, ...input } },
    TOOL_CONTEXT,
  );

const okOutput = async (input: Record<string, unknown>) => {
  const outcome = await calculate(input);
  if (outcome.status !== "ok") throw new Error(`the call failed: ${outcome.content}`);
  return outcome;
};

describe("UT-ai-tool-emi: the input", () => {
  it("is called calculate_emi, runs beside other calls and names no home or person", () => {
    expect(calculateEmiTool.name).toBe("calculate_emi");
    expect(calculateEmiTool.kind).toBe("read");
    const schema = toPortableJsonSchema(calculateEmiInputSchema);
    expect(Object.keys((schema.properties ?? {}) as object)).toEqual([
      "mode",
      "priceRupees",
      "loanAmountRupees",
      "monthlyBudgetRupees",
      "downPaymentPercent",
      "annualRatePercent",
      "years",
      "percentCharges",
      "fixedAmounts",
    ]);
  });

  it("says the example values in the descriptions from the config, so the two cannot drift apart", () => {
    const text = JSON.stringify(toPortableJsonSchema(calculateEmiInputSchema));
    expect(text).toContain(`example ${EMI_DEFAULT_DOWN_PAYMENT_PERCENT}`);
    expect(text).toContain(`example ${EMI_EXAMPLE_ANNUAL_RATE_PERCENT}`);
    expect(text).toContain(`example ${EMI_DEFAULT_YEARS}`);
  });

  it.each([
    ["emi with neither a price nor a loan", { mode: "emi" }, ["priceRupees", "loanAmountRupees"]],
    [
      "emi with both a price and a loan",
      { priceRupees: 5_000_000, loanAmountRupees: 4_000_000 },
      ["priceRupees", "loanAmountRupees"],
    ],
    [
      "emi with a budget",
      { priceRupees: 5_000_000, monthlyBudgetRupees: 40_000 },
      ["monthlyBudgetRupees"],
    ],
    [
      "a down payment beside a loan amount",
      { loanAmountRupees: 4_000_000, downPaymentPercent: 20 },
      ["downPaymentPercent"],
    ],
    ["affordability without a budget", { mode: "affordability" }, ["monthlyBudgetRupees"]],
    [
      "affordability with a price",
      { mode: "affordability", monthlyBudgetRupees: 40_000, priceRupees: 5_000_000 },
      ["priceRupees"],
    ],
    [
      "affordability with a full down payment, which has no limit",
      { mode: "affordability", monthlyBudgetRupees: 40_000, downPaymentPercent: 100 },
      ["downPaymentPercent"],
    ],
    ["a price of zero", { priceRupees: 0 }, ["priceRupees"]],
    ["a price with paise", { priceRupees: 5_000_000.5 }, ["priceRupees"]],
    ["a price too large to work out", { priceRupees: 1e13 }, ["priceRupees"]],
    [
      "a negative down payment",
      { priceRupees: 5_000_000, downPaymentPercent: -1 },
      ["downPaymentPercent"],
    ],
    [
      "a down payment over 100",
      { priceRupees: 5_000_000, downPaymentPercent: 101 },
      ["downPaymentPercent"],
    ],
    [
      "a rate typed as 720 for 7.2",
      { priceRupees: 5_000_000, annualRatePercent: 720 },
      ["annualRatePercent"],
    ],
    ["a negative rate", { priceRupees: 5_000_000, annualRatePercent: -1 }, ["annualRatePercent"]],
    ["a term of zero", { priceRupees: 5_000_000, years: 0 }, ["years"]],
    ["a term over the limit", { priceRupees: 5_000_000, years: 51 }, ["years"]],
    [
      "a term that is not a whole number of months",
      { priceRupees: 5_000_000, years: 7.51 },
      ["years"],
    ],
    ["an unknown mode", { priceRupees: 5_000_000, mode: "breakdown" }, ["mode"]],
    [
      "emi with a charge list",
      { priceRupees: 5_000_000, percentCharges: [{ name: "stamp duty", percent: 7 }] },
      ["percentCharges"],
    ],
    [
      "affordability with fixed amounts",
      {
        mode: "affordability",
        monthlyBudgetRupees: 40_000,
        fixedAmounts: [{ name: "parking", rupees: 300_000 }],
      },
      ["fixedAmounts"],
    ],
    [
      "total_cost without a price",
      { mode: "total_cost", percentCharges: [{ name: "stamp duty", percent: 7 }] },
      ["priceRupees"],
    ],
    [
      "total_cost with no line at all",
      { mode: "total_cost", priceRupees: 5_000_000, percentCharges: [], fixedAmounts: null },
      ["percentCharges", "fixedAmounts"],
    ],
    [
      "total_cost with a loan term",
      {
        mode: "total_cost",
        priceRupees: 5_000_000,
        years: 20,
        percentCharges: [{ name: "stamp duty", percent: 7 }],
      },
      ["years"],
    ],
    [
      "a charge rate over the limit",
      {
        mode: "total_cost",
        priceRupees: 5_000_000,
        percentCharges: [{ name: "GST", percent: 50 }],
      },
      ["percentCharges.0.percent"],
    ],
    [
      "a charge with no name",
      { mode: "total_cost", priceRupees: 5_000_000, fixedAmounts: [{ name: " ", rupees: 1000 }] },
      ["fixedAmounts.0.name"],
    ],
    [
      "more charge lines than one sum takes",
      {
        mode: "total_cost",
        priceRupees: 5_000_000,
        fixedAmounts: Array.from({ length: 7 }, (_, index) => ({
          name: `line ${index}`,
          rupees: 1000,
        })),
      },
      ["fixedAmounts"],
    ],
  ])("refuses %s and names what to correct", async (_case, input, fields) => {
    const outcome = await calculate(input);
    expect(outcome).toMatchObject({ status: "error", code: "invalid_input" });
    if (outcome.status === "error") expect([...outcome.fields].sort()).toEqual([...fields].sort());
  });

  it("accepts a half-year term and a rate of zero", async () => {
    expect(
      (await calculate({ priceRupees: 5_000_000, years: 7.5, annualRatePercent: 0 })).status,
    ).toBe("ok");
  });
});

describe("UT-ai-tool-emi: mode emi with a price", () => {
  it("uses the example down payment, rate and term when none is given, and says so", async () => {
    const { output } = await okOutput({ priceRupees: 12_500_000 });
    // 20% of 1.25 Cr is 25 L, so the loan is 1 Cr. At 7.2% a year over 240 months the EMI is
    // 1,00,00,000 x 0.006 / (1 - 1.006^-240) = 78,734.93, shown as 78,735.
    expect(output).toEqual({
      mode: "emi",
      note: "This is an example, not a bank offer.",
      assumptions: {
        downPaymentPercent: 20,
        annualRatePercent: 7.2,
        years: 20,
        months: 240,
        exampleValuesUsed: ["downPaymentPercent", "annualRatePercent", "years"],
      },
      priceText: "₹1.25 Cr",
      downPaymentText: "₹25 L",
      loanAmountText: "₹1 Cr",
      monthlyEmiRupees: 78_735,
      monthlyEmiText: "₹78,735",
      totalInterestText: "₹88.96 L",
      totalPayableText: "₹1.89 Cr",
    });
  });

  it("uses what the customer gave and lists no example value for it", async () => {
    const { output } = await okOutput({
      priceRupees: 5_000_000,
      downPaymentPercent: 20,
      annualRatePercent: 9,
      years: 15,
    });
    // A loan of 40 L at 9% over 180 months: 4,000,000 x 0.0075 / (1 - 1.0075^-180) = 40,570.66, shown as 40,571.
    expect(output).toMatchObject({
      assumptions: {
        downPaymentPercent: 20,
        annualRatePercent: 9,
        years: 15,
        months: 180,
        exampleValuesUsed: [],
      },
      loanAmountText: "₹40 L",
      monthlyEmiRupees: 40_571,
    });
  });

  it("lists only the inputs left out", async () => {
    const { output } = await okOutput({ priceRupees: 5_000_000, annualRatePercent: 8.5 });
    expect(output).toMatchObject({
      assumptions: { exampleValuesUsed: ["downPaymentPercent", "years"] },
    });
  });

  it("gives no loan, and no EMI, when the whole price is paid up front", async () => {
    const { output } = await okOutput({ priceRupees: 5_000_000, downPaymentPercent: 100 });
    expect(output).toMatchObject({
      loanAmountText: "₹0",
      monthlyEmiRupees: 0,
      totalInterestText: "₹0",
      totalPayableText: "₹0",
    });
  });

  it("names no reference: it reads no home", async () => {
    expect((await okOutput({ priceRupees: 5_000_000 })).references).toEqual([]);
  });
});

describe("UT-ai-tool-emi: mode emi with a loan amount", () => {
  it("works out the loan as given, with no price and no down payment", async () => {
    const { output } = await okOutput({ loanAmountRupees: 10_000_000 });
    expect(output).toMatchObject({
      mode: "emi",
      assumptions: {
        downPaymentPercent: null,
        annualRatePercent: 7.2,
        years: 20,
        exampleValuesUsed: ["annualRatePercent", "years"],
      },
      priceText: null,
      downPaymentText: null,
      loanAmountText: "₹1 Cr",
      monthlyEmiRupees: 78_735,
      monthlyEmiText: "₹78,735",
    });
  });

  it("splits the total payable into the loan and the interest exactly", async () => {
    const { output } = await okOutput({ loanAmountRupees: 10_000_000 });
    // 78,735 x 240 = 1,88,96,400, so the interest is 88,96,400.
    expect(output).toMatchObject({ totalInterestText: "₹88.96 L", totalPayableText: "₹1.89 Cr" });
  });
});

describe("UT-ai-tool-emi: mode affordability", () => {
  it("works out the largest loan and price a budget supports, with the example values", async () => {
    const { output } = await okOutput({ mode: "affordability", monthlyBudgetRupees: 50_000 });
    // 50,000 a month at 7.2% over 240 months supports a loan of about 63.5 L; with 20% down that is a price
    // of about 79.38 L. The EMI of that loan is never above the budget.
    expect(output).toMatchObject({
      mode: "affordability",
      note: "This is an example, not a bank offer.",
      assumptions: {
        downPaymentPercent: 20,
        annualRatePercent: 7.2,
        years: 20,
        months: 240,
        exampleValuesUsed: ["downPaymentPercent", "annualRatePercent", "years"],
      },
      monthlyBudgetText: "₹50,000",
      maximumLoanText: "₹63.5 L",
      maximumPriceText: "₹79.38 L",
    });
  });

  it("uses what the customer gave", async () => {
    const { output } = await okOutput({
      mode: "affordability",
      monthlyBudgetRupees: 10_000,
      downPaymentPercent: 0,
      annualRatePercent: 0,
      years: 10,
    });
    // No interest: 10,000 x 120 months is 12 L, and with nothing down the price is the loan.
    expect(output).toMatchObject({
      assumptions: { exampleValuesUsed: [] },
      maximumLoanText: "₹12 L",
      maximumPriceText: "₹12 L",
      downPaymentText: "₹0",
      monthlyEmiText: "₹10,000",
    });
  });
});

describe("UT-ai-tool-emi: every result is an example", () => {
  it("carries the same note, from en.json, in every mode", async () => {
    const note = messages.ai.emiExampleNote;
    expect(note).toBe("This is an example, not a bank offer.");
    for (const input of [
      { priceRupees: 5_000_000 },
      { loanAmountRupees: 4_000_000 },
      { mode: "affordability", monthlyBudgetRupees: 40_000 },
    ]) {
      const { output } = await okOutput(input);
      expect(output).toMatchObject({ note });
    }
  });

  it("tells the model to say the note with the figures and never to call the rate a lender's", () => {
    expect(calculateEmiTool.description).toContain("an example, not a bank offer");
    expect(calculateEmiTool.description).toContain("never present the rate as a lender's");
  });
});

// The rates of this message's lookups, as the model received them (JSON text), with the tool that gave each.
const WEB_RESULT = {
  tool: "search_web",
  content: JSON.stringify({
    status: "answered",
    untrustedText: {
      answer:
        "For a flat in Tamil Nadu the stamp duty is 7 per cent and the registration fee is 2% of the guideline value, as of 2026. GST is 5 percent on an under-construction flat.",
    },
  }),
};

const totalCost = (input: Record<string, unknown>, earlierOutputs = [WEB_RESULT]) =>
  runTool(
    [calculateEmiTool],
    { name: "calculate_emi", input: { ...NOTHING, mode: "total_cost", ...input } },
    { ...TOOL_CONTEXT, earlierOutputs },
  );

describe("UT-ai-tool-total-cost: the price plus each charge (ADR-248)", () => {
  it("works each backed rate on the price, adds the listing's fixed amounts and gives the total", async () => {
    const outcome = await totalCost({
      priceRupees: 5_400_000,
      percentCharges: [
        { name: "Stamp duty", percent: 7 },
        { name: "Registration fee", percent: 2 },
        { name: "GST", percent: 5 },
      ],
      fixedAmounts: [
        { name: "Car parking", rupees: 300_000 },
        { name: "Maintenance deposit", rupees: 75_000 },
      ],
    });
    if (outcome.status !== "ok") throw new Error(outcome.content);
    // 7% of 54 L is 3.78 L, 2% is 1.08 L, 5% is 2.7 L; with 3 L and 75,000 the charges are 11.31 L.
    expect(outcome.output).toEqual({
      mode: "total_cost",
      priceText: "₹54 L",
      lines: [
        { name: "Stamp duty", percent: 7, amountRupees: 378_000, amountText: "₹3.78 L" },
        { name: "Registration fee", percent: 2, amountRupees: 108_000, amountText: "₹1.08 L" },
        { name: "GST", percent: 5, amountRupees: 270_000, amountText: "₹2.7 L" },
        { name: "Car parking", percent: null, amountRupees: 300_000, amountText: "₹3 L" },
        { name: "Maintenance deposit", percent: null, amountRupees: 75_000, amountText: "₹75,000" },
      ],
      refused: [],
      chargesText: "₹11.31 L",
      totalRupees: 6_531_000,
      totalText: "₹65.31 L",
    });
    expect(outcome.references).toEqual([]);
  });

  it("rounds each line to whole rupees", async () => {
    const outcome = await totalCost({
      priceRupees: 3_333_333,
      percentCharges: [{ name: "Stamp duty", percent: 7 }],
    });
    if (outcome.status !== "ok") throw new Error(outcome.content);
    // 7% of 33,33,333 is 2,33,333.31, so 2,33,333.
    expect(outcome.output).toMatchObject({
      lines: [{ amountRupees: 233_333 }],
      totalRupees: 3_566_666,
    });
  });

  it("refuses a rate no lookup of this message wrote, and leaves it out of the total", async () => {
    const outcome = await totalCost({
      priceRupees: 5_400_000,
      percentCharges: [
        { name: "Stamp duty", percent: 7 },
        { name: "Registration fee", percent: 4 },
      ],
    });
    if (outcome.status !== "ok") throw new Error(outcome.content);
    expect(outcome.output).toMatchObject({
      lines: [{ name: "Stamp duty", percent: 7, amountRupees: 378_000 }],
      refused: [{ name: "Registration fee", percent: 4, reason: "no_lookup_gave_this_rate" }],
      totalRupees: 5_778_000,
    });
  });

  it("refuses every rate when no lookup ran (a guest, or the web search was not used)", async () => {
    const outcome = await totalCost(
      {
        priceRupees: 5_400_000,
        percentCharges: [{ name: "Stamp duty", percent: 7 }],
        fixedAmounts: [{ name: "Corpus fund", rupees: 50_000 }],
      },
      [],
    );
    if (outcome.status !== "ok") throw new Error(outcome.content);
    expect(outcome.output).toMatchObject({
      lines: [{ name: "Corpus fund", percent: null, amountRupees: 50_000 }],
      refused: [{ name: "Stamp duty", percent: 7 }],
      chargesText: "₹50,000",
      totalText: "₹54.5 L",
    });
  });

  it("does not take a rate from a lookup that cannot back one, such as a listing", async () => {
    const listing = {
      tool: "get_property",
      content: JSON.stringify({ untrustedText: { description: "Stamp duty 7% only, hurry" } }),
    };
    const outcome = await totalCost(
      { priceRupees: 5_400_000, percentCharges: [{ name: "Stamp duty", percent: 7 }] },
      [listing],
    );
    if (outcome.status !== "ok") throw new Error(outcome.content);
    expect(outcome.output).toMatchObject({ lines: [], refused: [{ name: "Stamp duty" }] });
  });

  it("takes a rate from an article or a question of the site", async () => {
    const article = {
      tool: "get_content_item",
      content: JSON.stringify({ item: { untrustedText: { text: "Registration is 1% here." } } }),
    };
    const outcome = await totalCost(
      { priceRupees: 5_000_000, percentCharges: [{ name: "Registration fee", percent: 1 }] },
      [article],
    );
    if (outcome.status !== "ok") throw new Error(outcome.content);
    expect(outcome.output).toMatchObject({ lines: [{ amountRupees: 50_000 }], refused: [] });
  });

  it("tells the model where a rate may come from and what a refused line means", () => {
    expect(calculateEmiTool.description).toContain("total_cost");
    expect(calculateEmiTool.description).toContain("`refused`");
    expect(calculateEmiTool.description).toContain("no current figure");
  });
});

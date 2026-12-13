/**
 * The facts of a project that two tools write the same way (`search_projects` and `get_project`), so a project
 * reads the same in a list and on its own, as `home-facts.ts` does for a home. Money is only ever turned into
 * text by `src/lib/format.ts`: the model repeats that text and never formats a price itself.
 */
import { z } from "zod";
import { OFFER_TYPES, priceOf, PRICE_TYPES, type PriceType } from "@/features/projects";
import { formatArea, formatMonth, formatPrice } from "@/lib/format";
import { isPrimeProject, type ProjectPrimeRules } from "@/lib/project-prime";
import type { ToolContext } from "./types";

/**
 * The one price of a project (ADR-148), as a number and as text, with what it means. Every field is null when the
 * developer gave no price. `priceType` says whether the price is a rate per sq ft, a basic price (without
 * registration, GST and other costs), an all inclusive price, or a rent; `offerType` says whether a commercial
 * project is for sale or for rent.
 */
export const projectPriceShape = {
  priceRupees: z.number().nonnegative().nullable(),
  priceText: z.string().min(1).nullable(),
  priceType: z.enum(PRICE_TYPES).nullable(),
  offerType: z.enum(OFFER_TYPES).nullable(),
  /** True when the price is at or above the Prime amount the admin set for its price type (ADR-208). */
  prime: z.boolean(),
};

export type ProjectPrices = {
  priceRupees: number | null;
  priceText: string | null;
  priceType: PriceType | null;
  offerType: "sale" | "rent" | null;
  prime: boolean;
};

const PRICE_TYPE_WORDS = {
  per_sqft: "domain.projectCard.priceType.perSqft",
  basic: "domain.projectCard.priceType.basic",
  all_inclusive: "domain.projectCard.priceType.allInclusive",
  rent_per_month: "domain.projectCard.priceType.rentPerMonth",
  rent_per_sqft_month: "domain.projectCard.priceType.rentPerSqftMonth",
} as const satisfies Record<PriceType, string>;

/**
 * The price as text the way the project page writes it ("₹8,500 per sq ft", "₹85 L basic price"): only this text is
 * quoted, so the model never formats money or words the meaning itself. `prime` comes from the admin's current Prime
 * amounts (ADR-208); it is a fact about the project, never a reason it ranks higher.
 */
export function projectPrices(
  project: {
    price: number | null;
    priceType: PriceType | null;
    offerType: "sale" | "rent" | null;
  },
  context: ToolContext,
  primeRules: ProjectPrimeRules,
): ProjectPrices {
  const price = priceOf(project);
  if (price === null) {
    return {
      priceRupees: null,
      priceText: null,
      priceType: null,
      offerType: project.offerType,
      prime: false,
    };
  }
  const amount = formatPrice(context.translate, context.locale, price.rupees);
  return {
    priceRupees: price.rupees,
    priceText:
      price.type === null
        ? amount
        : context.translate(PRICE_TYPE_WORDS[price.type], { price: amount }),
    priceType: price.type,
    offerType: project.offerType,
    prime: isPrimeProject(primeRules, { price: price.rupees, priceType: price.type }),
  };
}

/**
 * A project for rent's security deposit and maintenance (ADR-214), in the page's own words ("Deposit ₹1.5 L",
 * "Maintenance ₹2,500 per month"), so the model quotes them and never formats money; null when not given.
 */
export function rentAmountTexts(
  project: { securityDeposit: number | null; maintenancePerMonth: number | null },
  context: ToolContext,
): { securityDepositText: string | null; maintenanceText: string | null } {
  const money = (rupees: number) => formatPrice(context.translate, context.locale, rupees);
  return {
    securityDepositText:
      project.securityDeposit === null
        ? null
        : context.translate("projects.page.aside.deposit", {
            amount: money(project.securityDeposit),
          }),
    maintenanceText:
      project.maintenancePerMonth === null
        ? null
        : context.translate("projects.page.aside.maintenance", {
            amount: money(project.maintenancePerMonth),
          }),
  };
}

/**
 * True when the price is a total that can be compared with what a customer will pay: a basic price or an all
 * inclusive one. A rate per sq ft and a rent are not totals, so a search by the most a customer will pay leaves them out.
 */
export function isTotalPrice(type: PriceType | null): boolean {
  return type === "basic" || type === "all_inclusive";
}

/**
 * A project's price as it compares with a budget (ADR-246): the total of its smallest home (`low`) and of its largest
 * (`high`). A total price or a monthly rent is one figure. A rate per sq ft (or a rent per sq ft per month) is worked out
 * as an estimated total, rate × the smallest size up to rate × the largest size the builder gave (`area_min_sqft`,
 * `area_max_sqft`); with no size given there is no figure, so it never meets a budget, as before.
 */
export interface PriceSpan {
  readonly low: number;
  readonly high: number;
  /** Set when the totals are an estimate from the rate and the sizes; null for a price the builder gave as a total. */
  readonly estimate: {
    readonly areaMinSqft: number;
    readonly areaMaxSqft: number;
    /** True for a rent per sq ft per month: the totals are monthly rents. */
    readonly monthly: boolean;
  } | null;
}

/** The sizes a project's homes come in, as the project extras read gives them. */
export interface ProjectSizes {
  readonly areaMinSqft: number | null;
  readonly areaMaxSqft: number | null;
}

function estimated(
  rate: number,
  sizes: ProjectSizes | undefined,
  monthly: boolean,
): PriceSpan | null {
  const smallest = sizes?.areaMinSqft ?? sizes?.areaMaxSqft ?? null;
  const largest = sizes?.areaMaxSqft ?? sizes?.areaMinSqft ?? null;
  if (smallest === null || largest === null || smallest <= 0 || largest <= 0) return null;
  const areaMinSqft = Math.min(smallest, largest);
  const areaMaxSqft = Math.max(smallest, largest);
  return {
    low: Math.round(rate * areaMinSqft),
    high: Math.round(rate * areaMaxSqft),
    estimate: { areaMinSqft, areaMaxSqft, monthly },
  };
}

/**
 * The price span of a project, or null when it has none to compare: a monthly rent (a rent per month, or a rent per sq
 * ft per month worked out over the sizes) for a project for rent; a total (basic or all inclusive, or a rate per sq ft
 * worked out over the sizes) for a project for sale.
 */
export function priceSpan(
  project: { price: number | null; priceType: PriceType | null; offerType: "sale" | "rent" | null },
  sizes: ProjectSizes | undefined,
): PriceSpan | null {
  if (project.price === null) return null;
  const exact = { low: project.price, high: project.price, estimate: null };
  if (project.offerType === "rent") {
    if (project.priceType === "rent_per_month") return exact;
    return project.priceType === "rent_per_sqft_month"
      ? estimated(project.price, sizes, true)
      : null;
  }
  if (isTotalPrice(project.priceType)) return exact;
  return project.priceType === "per_sqft" ? estimated(project.price, sizes, false) : null;
}

/**
 * Whether a price span meets a budget (ADR-246): the smallest home at or under the maximum, and the largest at or above
 * the minimum. A total price is one figure, so this is the plain test it always was. With no budget everything fits;
 * with a budget, a project with no span never does.
 */
export function fitsBudget(
  span: PriceSpan | null,
  budget: { readonly minPrice: number | null; readonly maxPrice: number | null },
): boolean {
  if (budget.minPrice === null && budget.maxPrice === null) return true;
  if (span === null) return false;
  if (budget.maxPrice !== null && span.low > budget.maxPrice) return false;
  if (budget.minPrice !== null && span.high < budget.minPrice) return false;
  return true;
}

/**
 * An estimated total in words for the model (ADR-246), such as "about ₹54 L to ₹1.08 Cr for 1,200 sq.ft to 2,400
 * sq.ft", or null when the price is not an estimate. The amounts and areas are written only by `src/lib/format.ts`; the
 * few words around them are plain English data for the model to put in the customer's language, like a match reason
 * (`ranking/reasons.ts`), and never shown as they are.
 */
export function estimatedTotalText(span: PriceSpan | null, context: ToolContext): string | null {
  const estimate = span?.estimate ?? null;
  if (span === null || estimate === null) return null;
  const money = (rupees: number) => formatPrice(context.translate, context.locale, rupees);
  const area = (sqft: number) => formatArea(context.translate, context.locale, sqft);
  const prices =
    span.low === span.high ? money(span.low) : `${money(span.low)} to ${money(span.high)}`;
  const sizes =
    estimate.areaMinSqft === estimate.areaMaxSqft
      ? area(estimate.areaMinSqft)
      : `${area(estimate.areaMinSqft)} to ${area(estimate.areaMaxSqft)}`;
  return `about ${prices}${estimate.monthly ? " a month" : ""} for ${sizes}`;
}

/** A stored day (`YYYY-MM-DD`) as "Dec 2028", the way the project page writes possession; null when it is not a day. */
export function monthText(day: string | null, context: ToolContext): string | null {
  if (day === null) return null;
  const text = formatMonth(context.locale, day);
  return text === "" ? null : text;
}

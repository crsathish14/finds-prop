/**
 * How a project's price compares with a budget (ADR-246), shared by the AI chat and the projects page. Pure, with no
 * words: money is only ever turned into text by `src/lib/format.ts`.
 */

/** What the one price means (the same five values as `PRICE_TYPES` of the projects feature). */
type PriceType = "per_sqft" | "basic" | "all_inclusive" | "rent_per_month" | "rent_per_sqft_month";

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

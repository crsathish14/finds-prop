import "server-only";
import { z } from "zod";
import { ASSISTANT_BRAND_NAME } from "@/config/ai";
import { AI_RANKING_CANDIDATE_LIMIT } from "@/config/ai-ranking";
import { getProjects } from "@/features/projects";
import { DEFAULT_SORT, DEFAULT_VIEW } from "@/features/search";
import { formatPerSqft, formatPrice } from "@/lib/format";
import { cityFilterOf, CITY_MAX_CHARACTERS, withChosenCity } from "../city-filter";
import { localityKey } from "../localities";
import { inZone } from "../zones";
import { readHomes, zoneOfSearch } from "./zone-search";
import { asOfText } from "./as-of";
import type { AiChatTool } from "./types";
import { requireSignIn } from "./require-sign-in";

/**
 * `area_rates` (owner, 29 Nov 2026, AI upgrade piece D): what homes cost in one area, counted by code from what is
 * listed on findsprop now, so a first-time buyer can learn what a budget gets there. The rate per sq ft of the homes for
 * sale (the middle one and the usual range), the typical price of 1, 2 and 3 BHK homes, and the middle rate of the
 * new-build projects that give a rate per sq ft. A figure is given only when at least `AREA_RATES_MIN_LISTINGS`
 * listings back it, with how many did, so a figure from one or two homes is never passed off as the area's rate. It
 * reads what a signed-in visitor may see (the search and projects pages' own reads) and returns no listing.
 */

/** The fewest listings a figure may rest on. */
export const AREA_RATES_MIN_LISTINGS = 5;
const LOCALITY_MAX_CHARACTERS = 80;
const BEDROOMS = [1, 2, 3] as const;

export const areaRatesInputSchema = z.object({
  locality: z
    .string()
    .refine((value) => value.trim().length > 0 && value.trim().length <= LOCALITY_MAX_CHARACTERS)
    .describe(
      "The area (locality) as it is listed, such as Velachery, or a part of the city as the customer named it (for example South Chennai), which counts every area in it. At most 80 characters.",
    ),
  city: z
    .string()
    .nullable()
    .refine((value) => value === null || value.trim().length <= CITY_MAX_CHARACTERS)
    .describe("The city the customer named, or null for the city they chose on the site."),
});
export type AreaRatesInput = z.infer<typeof areaRatesInputSchema>;

const figureSchema = z
  .object({ text: z.string(), basedOn: z.number().int().positive() })
  .nullable();

export const areaRatesOutputSchema = z.object({
  /** When the listings were read, in India time: for you only, never write it. */
  asOf: z.string().min(1),
  /** Homes for sale in the area with a price and an area. */
  homesCounted: z.number().int().nonnegative(),
  /** The middle rate per sq ft of those homes, and the usual range (the middle half of them). */
  ratePerSqft: figureSchema,
  usualRange: z.object({ low: z.string(), high: z.string() }).nullable(),
  /** The middle price of the homes for sale with each bedroom count. */
  typicalPrice: z.array(
    z.object({ bhk: z.number().int().positive(), text: z.string(), basedOn: z.number().int() }),
  ),
  /** The middle rate per sq ft of the area's new-build projects that give one. */
  projectRatePerSqft: figureSchema,
  /** True when no figure could be given: too few listings in the area. */
  tooFew: z.boolean(),
});
export type AreaRatesOutput = z.infer<typeof areaRatesOutputSchema>;

/** The value at a share (0 to 1) of a sorted list, by nearest rank. */
function at(sorted: readonly number[], share: number): number {
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(share * sorted.length) - 1));
  return sorted[index] ?? 0;
}

function sorted(values: readonly number[]): number[] {
  return [...values].sort((first, second) => first - second);
}

/** Whole rupees, rounded to the nearest hundred for a rate and the nearest thousand for a price. */
const roundTo = (value: number, step: number) => Math.round(value / step) * step;

export const areaRatesTool: AiChatTool<AreaRatesInput, AreaRatesOutput> = {
  name: "area_rates",
  kind: "read",
  description: [
    `What homes cost in one area, counted from what is listed on ${ASSISTANT_BRAND_NAME} now: the middle rate per sq ft of the homes for sale and its usual range, the typical price of 1, 2 and 3 BHK homes, and the middle rate of the new-build projects there.`,
    "Use it when the customer asks about rates, prices or what a budget gets in an area. Take the spelling from list_localities when unsure.",
    `A figure is null when fewer than ${AREA_RATES_MIN_LISTINGS} listings back it. Say each figure as homes listed on ${ASSISTANT_BRAND_NAME} now (with \`basedOn\`), never as the market rate or a guideline value, and quote \`text\` exactly.`,
    "When the figure the customer asked about is null, do not stop there or ask which area first: in the same answer, search for the homes for sale there (same area, and the bedrooms they named) and show them with their own prices, as the homes listed now, never as the area's rate or a typical price.",
  ].join(" "),
  input: areaRatesInputSchema,
  output: areaRatesOutputSchema,
  async run(input, context) {
    requireSignIn(context);
    const city = cityFilterOf(withChosenCity(input, context.chosenCity).city);
    const locality = input.locality.trim();
    const zone = await zoneOfSearch(locality, city);
    const [homes, projects] = await Promise.all([
      readHomes(
        {
          sort: DEFAULT_SORT,
          show: AI_RANKING_CANDIDATE_LIMIT,
          view: DEFAULT_VIEW,
          listingType: "sale",
          locality,
        },
        city === null ? {} : { city },
      ),
      city === null ? getProjects() : getProjects(city),
    ]);
    if (homes.status === "failed") throw new Error("search results could not be read");

    const priced = homes.homes.filter(
      (home) => home.price > 0 && home.area_sqft !== null && home.area_sqft > 0,
    );
    const rates = sorted(priced.map((home) => home.price / (home.area_sqft ?? 1)));
    const enough = rates.length >= AREA_RATES_MIN_LISTINGS;
    const rate = (value: number) =>
      formatPerSqft(context.translate, context.locale, roundTo(value, 100));
    const price = (value: number) =>
      formatPrice(context.translate, context.locale, roundTo(value, 1000));

    const typicalPrice = BEDROOMS.flatMap((bhk) => {
      const prices = sorted(
        homes.homes.filter((home) => home.bhk === bhk && home.price > 0).map((home) => home.price),
      );
      return prices.length >= AREA_RATES_MIN_LISTINGS
        ? [{ bhk, text: price(at(prices, 0.5)), basedOn: prices.length }]
        : [];
    });

    const wanted = localityKey(locality);
    const projectRates =
      projects.status === "failed" || wanted === ""
        ? []
        : sorted(
            projects.projects
              .filter(
                (project) =>
                  project.priceType === "per_sqft" &&
                  project.price !== null &&
                  project.price > 0 &&
                  (zone === null
                    ? localityKey(project.locality).includes(wanted)
                    : inZone(zone, project.locality)),
              )
              .map((project) => project.price ?? 0),
          );
    const projectRatePerSqft =
      projectRates.length >= AREA_RATES_MIN_LISTINGS
        ? { text: rate(at(projectRates, 0.5)), basedOn: projectRates.length }
        : null;

    const output: AreaRatesOutput = {
      asOf: asOfText(homes.readAt, context),
      homesCounted: rates.length,
      ratePerSqft: enough ? { text: rate(at(rates, 0.5)), basedOn: rates.length } : null,
      usualRange: enough ? { low: rate(at(rates, 0.25)), high: rate(at(rates, 0.75)) } : null,
      typicalPrice,
      projectRatePerSqft,
      tooFew: !enough && typicalPrice.length === 0 && projectRatePerSqft === null,
    };
    return { output, references: [] };
  },
};

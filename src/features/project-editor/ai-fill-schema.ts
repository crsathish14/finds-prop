import { z } from "zod";
import type { ProjectFieldName, ProjectFieldValues } from "@/components/domain/project-fields";
import { TAMIL_NADU_DISTRICTS } from "@/lib/tamil-nadu-districts";
import {
  ACRES_MAX,
  ADDRESS_MAX,
  ADVANTAGES_MAX,
  AMENITIES_MAX,
  AREA_SQFT_MAX,
  BHK_MAX,
  BHK_MIN,
  DESCRIPTION_MAX,
  FLOOR_COUNT_MAX,
  FLOOR_COUNT_MIN,
  LOCALITY_MAX,
  LOCALITY_MIN,
  NAME_MAX,
  NAME_MIN,
  NEARBY_MAX,
  OFFER_TYPES,
  PLOT_STATUSES,
  PRICE_MAX,
  PRICE_TYPES,
  PROJECT_STATUSES,
  PROJECT_TYPES,
  PROPERTY_TYPES,
  RERA_NUMBER_MAX,
  RERA_NUMBER_PATTERN,
  SALE_TYPES,
  SPECIFICATIONS_MAX,
  TAG_MAX,
  TOWER_COUNT_MAX,
  TOWER_COUNT_MIN,
  VILLA_TYPES,
} from "./constants";
import { EMPTY_PROJECT_VALUES, reconcile } from "./form";

/**
 * The AI fill-in from pasted text (builder posting plan, PR 7, ADR-257): what the model may say, and the checks that
 * decide what is kept. Pure, so the checks are tested without a model. The model is a reader, not an authority: whatever
 * it returns is checked here against the same lists and limits the form uses, and anything that does not fit is dropped,
 * never guessed (plan section 4, "Guardrails"). A price, a possession month and a RERA number are kept only when the
 * words they came from are really in the text.
 */

/** The longest text a builder may paste, in characters (about 1,500 words; Tamil takes more tokens, so the cap is by characters). */
export const FILL_TEXT_MAX = 8000;
/** The shortest text worth a paid call. */
export const FILL_TEXT_MIN = 20;
/** The most the model may write back: the boxes of the form, no chat. */
export const FILL_MAX_OUTPUT_TOKENS = 2500;
/** How long one fill-in may take before the call is given up (milliseconds). */
export const FILL_TIME_LIMIT_MS = 45_000;
/** Fill-ins per builder per day: the owner's number (plan decision 17). The rate limit `builder_ai_fill` holds it. */
export const FILL_PER_DAY = 10;
/** The only model the builder AI may use (owner, 19 Dec 2026, decision 14). */
export const FILL_MODEL = "gpt-6-luna";
/** The prompt's version, written to the usage row so a change of wording can be told apart in the numbers. */
export const FILL_PROMPT_VERSION = "builder-fill-2";

export const FILL_TOOL_NAME = "set_fields";

const nullable = <T extends z.ZodType>(rule: T, about: string) => rule.nullable().describe(about);

/**
 * What the model fills: every box is "not given" (null) unless the text says it. The portable schema rule is that every
 * field is listed and "not given" is null. The quotes are the exact words of the text a figure came from.
 */
export const fillToolSchema = z.object({
  name: nullable(z.string(), "The project's name, as written."),
  projectType: nullable(z.enum(PROJECT_TYPES), "residential or commercial."),
  propertyType: nullable(
    z.enum(PROPERTY_TYPES),
    "What is sold or let: apartment, villa, plot (a residential plot or layout), vacant_land, flat, office or co_working.",
  ),
  offerType: nullable(z.enum(OFFER_TYPES), "sale or rent; only when the text says which."),
  saleType: nullable(
    z.enum(SALE_TYPES),
    "For a project for sale only: resale when the text says it is a resale, new when it says it is a new project or a new launch. null when the text does not say.",
  ),
  plotStatus: nullable(z.enum(PLOT_STATUSES), "For a plot only: investment or ready_to_build."),
  villaType: nullable(z.enum(VILLA_TYPES), "For a villa only: duplex, row_house or individual."),
  city: nullable(
    z.string(),
    "The Tamil Nadu district the project is in (Chennai, Coimbatore, Chengalpattu and so on), in English.",
  ),
  locality: nullable(z.string(), "The area or neighbourhood, as written."),
  address: nullable(z.string(), "The street address, only when the text gives one."),
  price: nullable(
    z.number(),
    "The starting price in whole rupees (80 lakh is 8000000, 1.2 crore is 12000000), or the rent a month for a project for rent. Only a price the text states.",
  ),
  priceQuote: nullable(z.string(), "The exact words of the text that give the price."),
  priceType: nullable(
    z.enum(PRICE_TYPES),
    "What the price means: per_sqft, basic, all_inclusive, rent_per_month or rent_per_sqft_month.",
  ),
  securityDeposit: nullable(z.number(), "Rent only: the security deposit in whole rupees."),
  depositQuote: nullable(z.string(), "The exact words of the text that give the deposit."),
  maintenancePerMonth: nullable(z.number(), "Rent only: the maintenance a month in whole rupees."),
  maintenanceQuote: nullable(z.string(), "The exact words of the text that give the maintenance."),
  areaMinSqft: nullable(z.number(), "The smallest area in square feet."),
  areaMaxSqft: nullable(z.number(), "The largest area in square feet."),
  bhkOptions: nullable(z.array(z.number()), "The bedroom counts offered, such as [2, 3]."),
  landAreaAcres: nullable(z.number(), "The land area in acres."),
  towerCount: nullable(z.number(), "The number of towers or blocks."),
  floorCount: nullable(z.number(), "The floors above the ground floor (G + 12 is 12)."),
  projectStatus: nullable(
    z.enum(PROJECT_STATUSES),
    "new_launch, under_construction or ready_to_move.",
  ),
  possessionMonth: nullable(z.string(), "The handover month as yyyy-mm, such as 2027-03."),
  possessionQuote: nullable(z.string(), "The exact words of the text that give the handover date."),
  reraStatus: nullable(
    z.enum(["registered", "applied"]),
    "registered only when a RERA number is in the text; applied when the text says the builder has applied and has no number yet.",
  ),
  reraNumber: nullable(z.string(), "The RERA number exactly as written. Never make one up."),
  description: nullable(z.string(), "A short description of the project, from the text only."),
  specifications: nullable(z.string(), "Construction and finish details, from the text only."),
  amenities: nullable(z.array(z.string()), "Amenities named in the text (pool, gym, park)."),
  advantages: nullable(z.array(z.string()), "Location advantages named in the text."),
  nearby: nullable(z.array(z.string()), "Nearby places named in the text."),
});

export type FillToolInput = z.infer<typeof fillToolSchema>;

/**
 * What the browser gets back: only the boxes that were filled, and which ones the builder has to check. `too_long` is a
 * brochure with more pages than the cap (ADR-258); it is the one failure the builder can fix, so it has its own word.
 */
export type FillDone = {
  status: "filled" | "nothing" | "failed" | "too_long";
  values: Partial<ProjectFieldValues>;
  marks: ProjectFieldName[];
};

export const NOTHING_FILLED: FillDone = { status: "nothing", values: {}, marks: [] };

// ---------------------------------------------------------------- the checks

const squeeze = (text: string): string =>
  text.normalize("NFC").toLowerCase().replace(/\s+/gu, " ").trim();

/**
 * True when the quote is really in the text (ignoring case and spacing). With no text to check against (`null`: a
 * brochure whose words we cannot read ourselves, ADR-258) nothing is ever backed, so the figure is dropped.
 */
function quoted(quote: string | null, text: string | null): quote is string {
  if (quote === null || text === null) return false;
  const wanted = squeeze(quote);
  return wanted.length >= 2 && squeeze(text).includes(wanted);
}

/** A sum of money is a digit (any script, so Tamil digits count) or a lakh, crore or thousand word. */
const MONEY_WORDS = /\p{Nd}|lakh|lac|crore|கோடி|லட்ச|ஆயிர|thousand/iu;
const HAS_DIGIT = /\p{Nd}/u;

const tidy = (value: string): string => value.replace(/[ \t]+/gu, " ").trim();

function wholeRupees(
  value: number | null,
  quote: string | null,
  text: string | null,
): string | null {
  if (value === null || !Number.isInteger(value) || value < 1 || value > PRICE_MAX) return null;
  if (!quoted(quote, text) || !MONEY_WORDS.test(quote)) return null;
  return String(value);
}

function decimal(value: number | null, most: number): string | null {
  if (value === null || !Number.isFinite(value) || value < 0.01 || value > most) return null;
  return String(Math.round(value * 100) / 100);
}

function count(value: number | null, least: number, most: number): string | null {
  if (value === null || !Number.isInteger(value) || value < least || value > most) return null;
  return String(value);
}

function tags(list: readonly string[] | null, most: number): string[] | null {
  if (list === null) return null;
  const kept: string[] = [];
  for (const raw of list) {
    const one = tidy(raw);
    if (one === "" || one.length > TAG_MAX) continue;
    if (kept.some((other) => other.toLowerCase() === one.toLowerCase())) continue;
    kept.push(one);
    if (kept.length === most) break;
  }
  return kept.length === 0 ? null : kept;
}

function text(value: string | null, least: number, most: number): string | null {
  if (value === null) return null;
  const one = tidy(value);
  return one.length < least || one.length > most ? null : one;
}

/** The RERA number as written in the text, when the model's number is really there and has the Tamil Nadu shape. */
function reraNumberIn(candidate: string | null, source: string | null): string | null {
  if (candidate === null || source === null) return null;
  const one = candidate.trim();
  if (one === "" || one.length > RERA_NUMBER_MAX || !RERA_NUMBER_PATTERN.test(one)) return null;
  const bare = (value: string) => value.toLowerCase().replace(/\s+/gu, "");
  return bare(source).includes(bare(one)) ? one : null;
}

const MONTH = /^(?:19|20)\d{2}-(?:0[1-9]|1[0-2])$/u;

/**
 * What a model's answer fills, after every check. `values` holds only boxes that survived; `marks` names them (the
 * builder checks each), and `dropped` counts what the model gave that did not fit. The boxes then go through the
 * form's own `reconcile`, so a box that does not apply to the kind of project is cleared as it is on the form.
 *
 * `source` is the text the figures must be found in. For a brochure PDF we have no text of our own to check against
 * (the model reads the file; a transcription written by the same model would prove nothing), so `source` is `null`:
 * the price, deposit, maintenance, handover month and RERA number are then never kept, and the builder types them.
 * Everything else is checked as for pasted text. Handing in the extracted text later restores the full checks.
 *
 * `base` is what the form already holds (the chat): whether a box applies is judged with it, so "resale" or "for rent"
 * answered on its own, after the kind of project, is not dropped.
 */
export function readFill(
  raw: unknown,
  source: string | null,
  base: ProjectFieldValues = EMPTY_PROJECT_VALUES,
): { values: Partial<ProjectFieldValues>; marks: ProjectFieldName[]; dropped: number } | null {
  const parsed = fillToolSchema.safeParse(raw);
  if (!parsed.success) return null;
  const given = parsed.data;
  const found: Partial<ProjectFieldValues> = {};
  // What the model gave, not counting the quotes that only back a figure: the dropped count is what did not survive.
  const asked = Object.entries(given).filter(
    ([key, value]) => !key.endsWith("Quote") && value !== null,
  ).length;

  const name = text(given.name, NAME_MIN, NAME_MAX);
  if (name !== null) found.name = name;
  if (given.projectType !== null) found.projectType = given.projectType;
  if (given.propertyType !== null) found.propertyType = given.propertyType;
  if (given.offerType !== null) found.offerType = given.offerType;
  if (given.saleType !== null) found.saleType = given.saleType;
  if (given.plotStatus !== null) found.plotStatus = given.plotStatus;
  if (given.villaType !== null) found.villaType = given.villaType;
  const district = TAMIL_NADU_DISTRICTS.find(
    (one) => one.toLowerCase() === (given.city ?? "").trim().toLowerCase(),
  );
  if (district !== undefined) found.city = district;
  const locality = text(given.locality, LOCALITY_MIN, LOCALITY_MAX);
  if (locality !== null) found.locality = locality;
  const address = text(given.address, 1, ADDRESS_MAX);
  if (address !== null) found.address = address;

  const price = wholeRupees(given.price, given.priceQuote, source);
  if (price !== null) found.price = price;
  if (given.priceType !== null) found.priceType = given.priceType;
  const deposit = wholeRupees(given.securityDeposit, given.depositQuote, source);
  if (deposit !== null) found.securityDeposit = deposit;
  const maintenance = wholeRupees(given.maintenancePerMonth, given.maintenanceQuote, source);
  if (maintenance !== null) found.maintenancePerMonth = maintenance;

  const smallest = decimal(given.areaMinSqft, AREA_SQFT_MAX);
  const largest = decimal(given.areaMaxSqft, AREA_SQFT_MAX);
  // An area range that runs backwards is a misreading: neither end is kept.
  const backwards = smallest !== null && largest !== null && Number(smallest) > Number(largest);
  if (smallest !== null && !backwards) found.areaMinSqft = smallest;
  if (largest !== null && !backwards) found.areaMaxSqft = largest;
  if (given.bhkOptions !== null) {
    const bedrooms = [
      ...new Set(
        given.bhkOptions.filter((one) => Number.isInteger(one) && one >= BHK_MIN && one <= BHK_MAX),
      ),
    ].sort((first, second) => first - second);
    if (bedrooms.length > 0) found.bhkOptions = bedrooms;
  }
  const acres = decimal(given.landAreaAcres, ACRES_MAX);
  if (acres !== null) found.landAreaAcres = acres;
  const towers = count(given.towerCount, TOWER_COUNT_MIN, TOWER_COUNT_MAX);
  if (towers !== null) found.towerCount = towers;
  const floors = count(given.floorCount, FLOOR_COUNT_MIN, FLOOR_COUNT_MAX);
  if (floors !== null) found.floorCount = floors;

  if (given.projectStatus !== null) found.projectStatus = given.projectStatus;
  if (
    given.possessionMonth !== null &&
    MONTH.test(given.possessionMonth) &&
    quoted(given.possessionQuote, source) &&
    HAS_DIGIT.test(given.possessionQuote ?? "")
  ) {
    found.possessionDate = given.possessionMonth;
  }

  // RERA: a number only if it is in the text and fits the shape; "applied" needs no number; nothing is ever guessed.
  const number = reraNumberIn(given.reraNumber, source);
  if (number !== null) {
    found.reraStatus = "registered";
    found.reraNumber = number;
  } else if (given.reraStatus === "applied") {
    found.reraStatus = "applied";
  }

  const description = text(given.description, 1, DESCRIPTION_MAX);
  if (description !== null) found.description = description;
  const specifications = text(given.specifications, 1, SPECIFICATIONS_MAX);
  if (specifications !== null) found.specifications = specifications;
  const amenities = tags(given.amenities, AMENITIES_MAX);
  if (amenities !== null) found.amenities = amenities;
  const advantages = tags(given.advantages, ADVANTAGES_MAX);
  if (advantages !== null) found.advantages = advantages;
  const nearby = tags(given.nearby, NEARBY_MAX);
  if (nearby !== null) found.nearby = nearby;

  // The form's own rules: a box that does not apply to this kind of project is cleared, as the form would clear it.
  const settled = reconcile({ ...base, ...found });
  const values: Partial<ProjectFieldValues> = {};
  const marks: ProjectFieldName[] = [];
  for (const name of Object.keys(found) as ProjectFieldName[]) {
    const kept = settled[name];
    const empty = Array.isArray(kept) ? kept.length === 0 : kept === "";
    if (empty) continue;
    (values as Record<string, unknown>)[name] = kept;
    marks.push(name);
  }
  return { values, marks, dropped: Math.max(0, asked - marks.length) };
}

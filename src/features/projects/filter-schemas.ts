import { z } from "zod";
import { BEDROOM_CHOICES, BUDGET_STEPS, RADIUS_CHOICES_KM } from "@/config/search-options";
import { PROJECT_STATUSES } from "./schemas";

/**
 * The address of the projects page (WEB-BL-019): name search, place (a locality, with its point and distance when it
 * was picked from the place search), builders, property type, BHK, maximum budget, status and sort, all kept in the
 * address (R-FE-11). One schema reads it. A value that does not fit is dropped, as if it was not there; a default is
 * never written back. The city is not here: it stays in the header selector. Zod only.
 *
 * The place is written as the resale page writes it (`locality`, `lat`, `lng`, `r`). An old link that says `area=`
 * is still read, as a locality with no point.
 */

/** The longest name search kept. */
export const PROJECT_SEARCH_MAX = 80;

/** The most builders one address may name; more are dropped, so an address cannot grow without limit. */
export const PROJECT_BUILDERS_MAX = 12;

/** The distances the place search offers (the resale page's), and the one used when none is in the address. */
export const PROJECT_RADIUS_CHOICES_KM = RADIUS_CHOICES_KM;
export const DEFAULT_PROJECT_RADIUS_KM = 5;

/** The kinds of project a visitor can pick: the chat's kinds without "house", which no project has. */
export const PROJECT_FILTER_TYPES = ["apartment", "villa", "plot", "commercial"] as const;

/** Featured first is the list's own order and the default. */
export const PROJECT_SORTS = ["featured", "newest", "price_asc", "price_desc"] as const;
export const DEFAULT_PROJECT_SORT = "featured" as const satisfies (typeof PROJECT_SORTS)[number];

/** The sale budget steps of the resale page: the only maximums the address accepts. */
export const PROJECT_BUDGET_STEPS: readonly number[] = BUDGET_STEPS.buy;

const bhkValues = BEDROOM_CHOICES.map(String) as unknown as readonly [string, ...string[]];

const coordinate = (limit: number) =>
  z
    .string()
    .regex(/^-?\d{1,3}(\.\d{1,8})?$/)
    .transform(Number)
    .refine((value) => Math.abs(value) <= limit);

/** A builder's id as written in the address: letters, digits and dashes only. */
const BUILDER_ID = /^[A-Za-z0-9-]{1,64}$/;

/** Each field reads its own text; one that does not fit becomes undefined and is left out. */
const fields = {
  keyword: z.string().trim().min(1).max(PROJECT_SEARCH_MAX),
  locality: z.string().trim().min(1).max(PROJECT_SEARCH_MAX),
  lat: coordinate(90),
  lng: coordinate(180),
  radiusKm: z
    .string()
    .regex(/^\d{1,2}$/)
    .transform(Number)
    .refine((km) => (PROJECT_RADIUS_CHOICES_KM as readonly number[]).includes(km)),
  type: z.enum(PROJECT_FILTER_TYPES),
  bhk: z.enum(bhkValues).transform(Number),
  max: z
    .string()
    .regex(/^\d{1,12}$/)
    .transform(Number)
    .refine((rupees) => PROJECT_BUDGET_STEPS.includes(rupees)),
  status: z.enum(PROJECT_STATUSES),
  sort: z.enum(PROJECT_SORTS),
} as const;

type ScalarField = keyof typeof fields;
export type ProjectFilterField = ScalarField | "builders";

/** The fields in the order they are written to an address. */
export const PROJECT_FILTER_FIELDS = [
  "keyword",
  "locality",
  "lat",
  "lng",
  "radiusKm",
  "builders",
  "type",
  "bhk",
  "max",
  "status",
  "sort",
] as const satisfies readonly ProjectFilterField[];

/** The names in the address that are not the field's name in code: the name search is `q`, the distance is `r`. */
const ADDRESS_NAMES: Partial<Record<ProjectFilterField, string>> = { keyword: "q", radiusKm: "r" };
export const PROJECT_SEARCH_ADDRESS_NAME = "q";
export function projectFilterAddressName(field: ProjectFilterField): string {
  return ADDRESS_NAMES[field] ?? field;
}

/** What the address holds once read: the filters as given, and the sort (featured when left out). */
export type ProjectFilters = {
  keyword?: string;
  /** The place's name, or a zone's ("South Chennai"), or typed text. */
  locality?: string;
  /** The point of a place picked from the place search; only with a locality. */
  point?: { lat: number; lng: number };
  /** How far around the point to look; only with a point. Left out means the default. */
  radiusKm?: number;
  /** The ids of the chosen builders. */
  builders?: string[];
  type?: (typeof PROJECT_FILTER_TYPES)[number];
  bhk?: number;
  max?: number;
  status?: (typeof PROJECT_STATUSES)[number];
  sort: (typeof PROJECT_SORTS)[number];
};

/** What a page gets for its `searchParams`. */
export type ProjectFilterInput = Readonly<Record<string, string | string[] | undefined>>;

function firstOf(input: ProjectFilterInput, name: string): string | undefined {
  const raw = input[name];
  return Array.isArray(raw) ? raw[0] : raw;
}

/** The builder ids of a comma list: valid ones only, each once, no more than `PROJECT_BUILDERS_MAX`. */
function parseBuilderIds(text: string | undefined): string[] {
  if (text === undefined) return [];
  const ids: string[] = [];
  for (const part of text.split(",")) {
    const id = part.trim();
    if (BUILDER_ID.test(id) && !ids.includes(id)) ids.push(id);
  }
  return ids.slice(0, PROJECT_BUILDERS_MAX);
}

/**
 * The filters in an address. A repeated key counts as its first value; a value that is not valid is dropped; nothing
 * is thrown. A point needs both coordinates and a locality, and a distance needs a point.
 */
export function parseProjectFilters(input: ProjectFilterInput): ProjectFilters {
  const filters: ProjectFilters = { sort: DEFAULT_PROJECT_SORT };
  const target: Record<string, unknown> = filters;
  const read = (field: ScalarField, name = projectFilterAddressName(field)): unknown => {
    const text = firstOf(input, name);
    if (text === undefined) return undefined;
    const parsed = fields[field].safeParse(text);
    return parsed.success ? parsed.data : undefined;
  };
  for (const field of ["keyword", "type", "bhk", "max", "status", "sort"] as const) {
    const value = read(field);
    if (value !== undefined) target[field] = value;
  }
  // `area` is the name an earlier version of the page used for the place.
  const locality = read("locality") ?? read("locality", "area");
  if (typeof locality === "string") {
    filters.locality = locality;
    const lat = read("lat");
    const lng = read("lng");
    if (typeof lat === "number" && typeof lng === "number") {
      filters.point = { lat, lng };
      const radius = read("radiusKm");
      if (typeof radius === "number" && radius !== DEFAULT_PROJECT_RADIUS_KM) {
        filters.radiusKm = radius;
      }
    }
  }
  const builders = parseBuilderIds(firstOf(input, "builders"));
  if (builders.length > 0) filters.builders = builders;
  return filters;
}

/** A coordinate as written: six decimals (about 10 cm) are enough. */
function coordinateText(value: number): string {
  return String(Number(value.toFixed(6)));
}

/**
 * The address text of some filters (without a leading "?"): every field that is set, in a fixed order, and the sort
 * only when it is not the default. Empty when nothing is set.
 */
export function projectFiltersToQuery(filters: Partial<ProjectFilters>): string {
  const query = new URLSearchParams();
  const put = (field: ProjectFilterField, value: string | number | undefined) => {
    if (value !== undefined) query.set(projectFilterAddressName(field), String(value));
  };
  put("keyword", filters.keyword);
  put("locality", filters.locality);
  if (filters.locality !== undefined && filters.point !== undefined) {
    put("lat", coordinateText(filters.point.lat));
    put("lng", coordinateText(filters.point.lng));
    if (filters.radiusKm !== undefined && filters.radiusKm !== DEFAULT_PROJECT_RADIUS_KM) {
      put("radiusKm", filters.radiusKm);
    }
  }
  if (filters.builders !== undefined && filters.builders.length > 0) {
    put("builders", filters.builders.slice(0, PROJECT_BUILDERS_MAX).join(","));
  }
  put("type", filters.type);
  put("bhk", filters.bhk);
  put("max", filters.max);
  put("status", filters.status);
  if (filters.sort !== undefined && filters.sort !== DEFAULT_PROJECT_SORT)
    put("sort", filters.sort);
  return query.toString();
}

/** How many filters narrow the list (the sort is not one; the distance belongs to the place; builders are one). */
export function countProjectFilters(filters: ProjectFilters): number {
  return [
    filters.keyword,
    filters.locality,
    filters.builders !== undefined && filters.builders.length > 0 ? true : undefined,
    filters.type,
    filters.bhk,
    filters.max,
    filters.status,
  ].filter((value) => value !== undefined).length;
}

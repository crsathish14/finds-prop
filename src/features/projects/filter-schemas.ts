import { z } from "zod";
import { BEDROOM_CHOICES, BUDGET_STEPS } from "@/config/search-options";
import { PROJECT_STATUSES } from "./schemas";

/**
 * The address of the projects page (WEB-BL-019): name search, area, property type, BHK, maximum budget, status and
 * sort, all kept in the address (R-FE-11). One schema reads it. A value that does not fit is dropped, as if it was
 * not there; a default is never written back. The city is not here: it stays in the header selector. Zod only.
 */

/** The longest name search kept. */
export const PROJECT_SEARCH_MAX = 80;

/** The kinds of project a visitor can pick: the chat's kinds without "house", which no project has. */
export const PROJECT_FILTER_TYPES = ["apartment", "villa", "plot", "commercial"] as const;

/** Featured first is the list's own order and the default. */
export const PROJECT_SORTS = ["featured", "newest", "price_asc", "price_desc"] as const;
export const DEFAULT_PROJECT_SORT = "featured" as const satisfies (typeof PROJECT_SORTS)[number];

/** The sale budget steps of the resale page: the only maximums the address accepts. */
export const PROJECT_BUDGET_STEPS: readonly number[] = BUDGET_STEPS.buy;

const bhkValues = BEDROOM_CHOICES.map(String) as unknown as readonly [string, ...string[]];

/** Each field reads its own text; one that does not fit becomes undefined and is left out. */
const fields = {
  keyword: z.string().trim().min(1).max(PROJECT_SEARCH_MAX),
  area: z.string().trim().min(1).max(PROJECT_SEARCH_MAX),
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

export type ProjectFilterField = keyof typeof fields;

/** The fields in the order they are written to an address. */
export const PROJECT_FILTER_FIELDS = [
  "keyword",
  "area",
  "type",
  "bhk",
  "max",
  "status",
  "sort",
] as const;

/** The one field whose name in the address is not its name in code: the name search is `q`, as on the search page. */
export const PROJECT_SEARCH_ADDRESS_NAME = "q";
export function projectFilterAddressName(field: ProjectFilterField): string {
  return field === "keyword" ? PROJECT_SEARCH_ADDRESS_NAME : field;
}

/** What the address holds once read: the filters as given, and the sort (featured when left out). */
export type ProjectFilters = {
  keyword?: string;
  area?: string;
  type?: (typeof PROJECT_FILTER_TYPES)[number];
  bhk?: number;
  max?: number;
  status?: (typeof PROJECT_STATUSES)[number];
  sort: (typeof PROJECT_SORTS)[number];
};

/** What a page gets for its `searchParams`. */
export type ProjectFilterInput = Readonly<Record<string, string | string[] | undefined>>;

/**
 * The filters in an address. A repeated key counts as its first value; a value that is not valid is dropped; nothing
 * is thrown.
 */
export function parseProjectFilters(input: ProjectFilterInput): ProjectFilters {
  const filters: ProjectFilters = { sort: DEFAULT_PROJECT_SORT };
  const target: Record<string, unknown> = filters;
  for (const field of PROJECT_FILTER_FIELDS) {
    const raw = input[projectFilterAddressName(field)];
    const first = Array.isArray(raw) ? raw[0] : raw;
    if (first === undefined) continue;
    const parsed = fields[field].safeParse(first);
    if (parsed.success) target[field] = parsed.data;
  }
  return filters;
}

/**
 * The address text of some filters (without a leading "?"): every field that is set, in a fixed order, and the sort
 * only when it is not the default. Empty when nothing is set.
 */
export function projectFiltersToQuery(filters: Partial<ProjectFilters>): string {
  const query = new URLSearchParams();
  for (const field of PROJECT_FILTER_FIELDS) {
    const value = filters[field];
    if (value === undefined) continue;
    if (field === "sort" && value === DEFAULT_PROJECT_SORT) continue;
    query.set(projectFilterAddressName(field), String(value));
  }
  return query.toString();
}

/** How many filters narrow the list (the sort is not one). */
export function countProjectFilters(filters: ProjectFilters): number {
  return [
    filters.keyword,
    filters.area,
    filters.type,
    filters.bhk,
    filters.max,
    filters.status,
  ].filter((value) => value !== undefined).length;
}

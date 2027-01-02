import { AI_BUDGET_LABEL_MAX } from "@/config/ai-ranking";
import type { ListingRow, SearchParams } from "@/features/search";
import { distanceKm } from "@/lib/distance";
import { localityKey } from "@/lib/locality-key";
import { projectIsKind } from "@/lib/project-kind";
import { isPrimeProject, type ProjectPrimeRules } from "@/lib/project-prime";
import { fitsBudget, priceSpan } from "@/lib/project-price-span";
import { onResaleAndRent } from "./address";
import type { ProjectKind } from "./queries";
import type { ProjectListItem } from "./types";
import { bhkSizes } from "./view";

/**
 * The builder and agent projects on Resale and rent (ADR-277): resales and projects for rent, in one list with the
 * homes. Pure: which projects meet the search, their order, and the merge of the two lists. The database narrows the
 * projects to this market (`live_project_list(p_market)`) and the homes with `search_properties()`, which is unchanged.
 * The rules for kind, budget and distance are the projects page's and the AI chat's (`src/lib/`).
 */

export interface ResaleContext {
  /** By slug: what the list does not carry (`getProjectKinds`). A project with no entry has no kind, size or date. */
  readonly extras: ReadonlyMap<string, ProjectKind>;
  readonly primeRules: ProjectPrimeRules;
  /** How far around a searched place, in km. */
  readonly radiusKm: number;
}

/** A project that meets the search, with its place in the order: the lower rank first, none last. */
export interface RankedProject {
  readonly project: ProjectListItem;
  readonly rank: number | null;
}

export type ListedItem =
  { kind: "home"; home: ListingRow } | { kind: "project"; project: ProjectListItem };

type Sort = SearchParams["sort"];

/** The order that is used: "nearest first" needs a place, as the homes' own read has it (`toSearchRpcArgs`). */
function usedSort(params: SearchParams): Sort {
  const hasPlace = params.lat !== undefined && params.lng !== undefined;
  return params.sort === "distance" && !hasPlace ? "newest" : params.sort;
}

/** Km from the searched place to the project, or null without a place or a point. */
function kmFrom(params: SearchParams, extra: ProjectKind | undefined): number | null {
  if (params.lat === undefined || params.lng === undefined) return null;
  if (extra?.latitude == null || extra.longitude == null) return null;
  return distanceKm(
    { lat: params.lat, lng: params.lng },
    { lat: extra.latitude, lng: extra.longitude },
  );
}

/**
 * The place, as the projects page reads it: within the radius of the picked place, or (with no point of its own) of the
 * same locality name. A typed locality matches like the homes' one: the locality holds the text.
 */
function inPlace(project: ProjectListItem, params: SearchParams, context: ResaleContext): boolean {
  const locality = localityKey(params.locality ?? "");
  if (locality !== "" && !localityKey(project.locality).includes(locality)) return false;
  if (params.lat === undefined || params.lng === undefined) return true;
  const named = localityKey(params.place ?? "");
  if (named !== "" && ` ${localityKey(project.locality)} `.includes(` ${named} `)) return true;
  const km = kmFrom(params, context.extras.get(project.slug));
  return km !== null && km <= context.radiusKm;
}

/** Every word of the keyword is a word of the project's name, locality or developer. */
function hasWords(project: ProjectListItem, keyword: string | undefined): boolean {
  const words = localityKey(keyword ?? "")
    .split(" ")
    .filter((word) => word !== "");
  const text = ` ${localityKey(`${project.name} ${project.locality} ${project.developerName}`)} `;
  return words.every((word) => text.includes(` ${word} `));
}

/** Featured is the blue tick, Prime the admin's amounts (ADR-208), budget the amounts of a home's budget label. */
function hasLabel(
  project: ProjectListItem,
  label: SearchParams["label"],
  context: ResaleContext,
): boolean {
  if (label === undefined) return true;
  if (label === "featured") return project.featured;
  if (label === "prime") return isPrimeProject(context.primeRules, project);
  const span = priceSpan(project, context.extras.get(project.slug));
  const most = project.offerType === "rent" ? AI_BUDGET_LABEL_MAX.rent : AI_BUDGET_LABEL_MAX.sale;
  return span !== null && span.low <= most;
}

/** Whether a project belongs to this page and meets every filter of the search. */
function fits(project: ProjectListItem, params: SearchParams, context: ResaleContext): boolean {
  if (!onResaleAndRent(project)) return false;
  const rent = project.offerType === "rent";
  if (params.listingType !== undefined && rent !== (params.listingType === "rent")) return false;
  const extra = context.extras.get(project.slug);
  if (params.propertyType !== undefined && !projectIsKind(extra, params.propertyType)) return false;
  if (params.bhk !== undefined && !bhkSizes(project.bhkOptions).includes(params.bhk)) return false;
  const budget = { minPrice: params.minPrice ?? null, maxPrice: params.maxPrice ?? null };
  return (
    fitsBudget(priceSpan(project, extra), budget) &&
    inPlace(project, params, context) &&
    hasWords(project, params.keyword) &&
    hasLabel(project, params.label, context)
  );
}

/** A time as a rank: the later, the lower. */
function laterFirst(time: string | null | undefined): number | null {
  const at = time ? Date.parse(time) : Number.NaN;
  return Number.isNaN(at) ? null : -at;
}

function negated(value: number | null | undefined): number | null {
  return value == null ? null : -value;
}

function projectRank(
  project: ProjectListItem,
  params: SearchParams,
  context: ResaleContext,
): number | null {
  const extra = context.extras.get(project.slug);
  switch (usedSort(params)) {
    case "price_asc":
      return priceSpan(project, extra)?.low ?? null;
    case "price_desc":
      return negated(priceSpan(project, extra)?.low);
    case "area_desc":
      return negated(extra?.areaMaxSqft ?? extra?.areaMinSqft);
    case "distance":
      return kmFrom(params, extra);
    default:
      return laterFirst(extra?.createdAt);
  }
}

function homeRank(home: ListingRow, sort: Sort): number | null {
  switch (sort) {
    case "price_asc":
      return home.price;
    case "price_desc":
      return -home.price;
    case "area_desc":
      return negated(home.area_sqft);
    case "distance":
      return home.distance_km ?? null;
    default:
      return laterFirst(home.published_at);
  }
}

/** Whether the first comes before the second: a lower rank, and anything with a rank before nothing. */
function before(first: number | null, second: number | null): boolean {
  return first !== null && (second === null || first < second);
}

/** The projects that meet the search, in its order; equal ones keep the list's own order. */
export function resaleProjects(
  projects: readonly ProjectListItem[],
  params: SearchParams,
  context: ResaleContext,
): RankedProject[] {
  return projects
    .filter((project) => fits(project, params, context))
    .map((project) => ({ project, rank: projectRank(project, params, context) }))
    .sort((first, second) => {
      if (before(first.rank, second.rank)) return -1;
      return before(second.rank, first.rank) ? 1 : 0;
    });
}

/**
 * The homes and the projects as one list, at most `limit` long. Both come in the search's order; the homes keep the
 * database's order and a home goes first on a tie. The homes given must be the first `limit` of the search (or all),
 * so that none that belongs in the list is missing.
 */
export function mergeListings(
  homes: readonly ListingRow[],
  projects: readonly RankedProject[],
  params: SearchParams,
  limit: number,
): ListedItem[] {
  const sort = usedSort(params);
  const listed: ListedItem[] = [];
  let nextHome = 0;
  let nextProject = 0;
  while (listed.length < limit) {
    const home = homes[nextHome];
    const ranked = projects[nextProject];
    if (ranked !== undefined && (home === undefined || before(ranked.rank, homeRank(home, sort)))) {
      listed.push({ kind: "project", project: ranked.project });
      nextProject += 1;
    } else if (home !== undefined) {
      listed.push({ kind: "home", home });
      nextHome += 1;
    } else break;
  }
  return listed;
}

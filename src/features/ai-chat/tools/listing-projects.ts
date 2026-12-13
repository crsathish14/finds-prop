import "server-only";
import { AI_BUDGET_LABEL_MAX } from "@/config/ai-ranking";
import { bhkSizes, type ProjectListItem } from "@/features/projects";
import { isPrimeProject, type ProjectPrimeRules } from "@/lib/project-prime";
import { cityFilterOf } from "../city-filter";
import { localityKey } from "../localities";
import { inZone, type Zone } from "../zones";
import { zoneOfSearch } from "./zone-search";
import {
  getPrimeRules,
  getProjectExtras,
  getPromotionLists,
  type ProjectExtras,
} from "../ranking/reads.server";
import type { NarrowItem } from "../narrow";
import { carriesFeatured, projectTier, type PromotionLists } from "../ranking/promotions";
import type { RankFeatures } from "../ranking/rank";
import { fitsBudget, priceSpan, type PriceSpan } from "./project-facts";
import { kindFits, kindsOf, projectIsKind } from "./property-kinds";
import { PROPERTY_TYPES, type PropertyType } from "@/config/search-options";
import { projectFeatures } from "./search-projects";
import { liveProjects } from "./live-projects";
import type { ToolContext } from "./types";

/**
 * The projects a home search lists beside the homes (ADR-215): one list of homes and projects, ranked together. A buy
 * search reads projects for sale, a rent search projects for rent, a search for either reads both. For every customer,
 * a guest too (owner, 29 Nov 2026), also with an order or a label of the customer's own (owner, 29 Nov 2026: a project
 * is a home), and from the same cached list the projects page shows (live projects of active builders, at
 * most the list's limit).
 */

/** The home search's filters a project is matched on. */
export interface ProjectMatchFilters {
  readonly listingType: "sale" | "rent" | null;
  readonly propertyTypes: readonly PropertyType[] | null;
  readonly bhk: number | null;
  readonly minPrice: number | null;
  readonly maxPrice: number | null;
  readonly city: string | null;
  readonly locality: string | null;
  readonly keyword: string | null;
  readonly label: string | null;
  readonly sort: string | null;
}

export interface ListedProjects {
  readonly projects: readonly ProjectListItem[];
  readonly primeRules: ProjectPrimeRules;
  /** The ranking features of a listed project, with the price that compares with the customer's budget. */
  readonly featuresOf: (project: ProjectListItem) => RankFeatures;
  /** Where a listed project is, or null when the builder gave no position (a search near a place). */
  readonly pointOf?: (project: ProjectListItem) => { lat: number; lng: number } | null;
  /** Its largest unit in sq ft, for the largest-first order, or null when not given. */
  readonly areaOf?: (project: ProjectListItem) => number | null;
  /**
   * The price it is put in a cheapest or dearest first order by, or null when not known: its comparable price, but
   * only when that price is for the bedrooms asked for (a project's one price is its cheapest unit, which may be a
   * smaller home: with bedrooms asked for, only a project of that one size has a known price).
   */
  readonly sortPriceOf?: (project: ProjectListItem, bhk: number | null) => number | null;
  /** Its price span (ADR-246), for the estimated total of a project priced per sq ft; null when it has none. */
  readonly spanOf?: (project: ProjectListItem) => PriceSpan | null;
}

/**
 * The price of a project that compares with a home search's budget: a monthly rent for a project for rent, a total for
 * a project for sale. A rate per sq ft (or a rent per sq ft per month) counts by the estimated total of its smallest
 * home when the builder gave the sizes (ADR-246); without them it is null and never meets a budget.
 */
export function comparablePrice(
  project: ProjectListItem,
  sizes?: Pick<ProjectExtras, "areaMinSqft" | "areaMaxSqft">,
): number | null {
  return priceSpan(project, sizes)?.low ?? null;
}

/** Whether the offer fits: rent for a rent search, anything but rent for a buy search. */
function offerFits(project: ProjectListItem, listingType: "sale" | "rent" | null): boolean {
  if (listingType === null) return true;
  return listingType === "rent" ? project.offerType === "rent" : project.offerType !== "rent";
}

/**
 * Every filter but the kind and the budget, which need the extra read: the kind is the builder's own word, and a price
 * per sq ft meets a budget by the sizes (ADR-246).
 */
function matchesBeforeExtras(
  project: ProjectListItem,
  filters: ProjectMatchFilters,
  zone: Zone | null,
): boolean {
  const locality = localityKey(filters.locality?.trim() ?? "");
  if (zone !== null) {
    if (!inZone(zone, project.locality)) return false;
  } else if (locality !== "" && !localityKey(project.locality).includes(locality)) return false;
  const keyword = localityKey(filters.keyword?.trim() ?? "");
  if (keyword !== "" && !localityKey(`${project.name} ${project.locality}`).includes(keyword)) {
    return false;
  }
  if (!offerFits(project, filters.listingType)) return false;
  if (filters.bhk !== null && !bhkSizes(project.bhkOptions).includes(filters.bhk)) return false;
  return true;
}

/**
 * Whether a project carries a home label (owner, 29 Nov 2026): featured when it carries the Featured label in the chat
 * (a paid tier, ADR-215), Prime by the super admin's Prime amounts (ADR-208), budget by the same amounts as a home's
 * budget label. With no label, every project fits.
 */
function labelFits(
  project: ProjectListItem,
  extra: ProjectExtras | undefined,
  label: string | null,
  promotions: PromotionLists,
  primeRules: ProjectPrimeRules,
): boolean {
  if (label === null) return true;
  if (label === "featured") {
    const tier = projectTier(
      { slug: project.slug, builderId: project.builderId ?? null, featured: project.featured },
      promotions,
    );
    return carriesFeatured(tier);
  }
  if (label === "prime") return isPrimeProject(primeRules, project);
  if (label === "budget") {
    const price = comparablePrice(project, extra);
    if (price === null) return false;
    return (
      price <= (project.offerType === "rent" ? AI_BUDGET_LABEL_MAX.rent : AI_BUDGET_LABEL_MAX.sale)
    );
  }
  return false;
}

/** The filters tested after the extra read: the kind (the builder's word), the budget and the label. */
function fitsAfterExtras(
  project: ProjectListItem,
  extra: ProjectExtras | undefined,
  filters: ProjectMatchFilters,
  promotions: PromotionLists,
  primeRules: ProjectPrimeRules,
): boolean {
  return (
    kindFits(extra, kindsOf(filters.propertyTypes)) &&
    fitsBudget(priceSpan(project, extra), filters) &&
    labelFits(project, extra, filters.label, promotions, primeRules)
  );
}

/**
 * The projects that match a home search, with what the ranking needs, or null when the search lists none. A failed
 * read lists none: the homes still answer.
 */
export async function projectsForHomeSearch(
  filters: ProjectMatchFilters,
  context: ToolContext,
): Promise<ListedProjects | null> {
  const named = cityFilterOf(filters.city);
  // A part of the city ("South Chennai", ADR-224) lists the projects of every area in it, in its own city.
  const zone = await zoneOfSearch(filters.locality?.trim() ?? null, named);
  const city = zone?.city ?? named;
  const [list, primeRules] = await Promise.all([
    liveProjects(city, context).catch(() => null),
    getPrimeRules(),
  ]);
  if (list === null || list.status === "failed") return null;
  const candidates = list.projects.filter((project) => matchesBeforeExtras(project, filters, zone));
  const [promotions, extras] = await Promise.all([
    getPromotionLists(),
    getProjectExtras(
      candidates.map((project) => project.slug),
      !context.signedIn,
    ),
  ]);
  const projects = candidates.filter((project) =>
    fitsAfterExtras(project, extras.get(project.slug), filters, promotions, primeRules),
  );
  const now = Date.now();
  return {
    projects,
    primeRules,
    featuresOf: (project) => ({
      ...projectFeatures(project, extras, promotions, now),
      price: comparablePrice(project, extras.get(project.slug)),
    }),
    pointOf: (project) => extras.get(project.slug)?.point ?? null,
    areaOf: (project) => extras.get(project.slug)?.areaMaxSqft ?? null,
    sortPriceOf: (project, bhk) => {
      const price = comparablePrice(project, extras.get(project.slug));
      if (bhk === null) return price;
      const sizes = bhkSizes(project.bhkOptions);
      return sizes.length === 1 && sizes[0] === bhk ? price : null;
    },
    spanOf: (project) => priceSpan(project, extras.get(project.slug)),
  };
}

/** The listed projects as the narrowing count reads them (`narrow.ts`): their area and BHK sizes. */
export function projectNarrowItems(projects: readonly ProjectListItem[]): NarrowItem[] {
  return projects.map((project) => ({
    locality: project.locality,
    bhks: bhkSizes(project.bhkOptions),
  }));
}

/**
 * Every live project of a city with what the extras read says about it (ADR-216 amendment of 13 Dec 2026, AI first-time
 * buyer plan step 2), for a search that found nothing: the nearby areas and the other kinds are counted from it, over
 * the homes and the projects together. One list read and one extras read, a guest's through the server-only reads
 * (`liveProjects`, `getProjectExtras`), so no database grant changes. Null when the list cannot be read: the counts are
 * then left out, never wrong.
 */
export interface ProjectStock {
  readonly projects: readonly ProjectListItem[];
  /** What the extras read says about one of them, or undefined when it gave nothing. */
  readonly extraOf: (project: ProjectListItem) => ProjectExtras | undefined;
  /** Where it is, or null when the builder gave no position. */
  readonly pointOf: (project: ProjectListItem) => { lat: number; lng: number } | null;
  /** Each kind a search for it would list the project under (the builder's word, ADR-246). */
  readonly kindsOf: (project: ProjectListItem) => PropertyType[];
  /** Whether a home search with these filters lists it, exactly as `projectsForHomeSearch` decides. */
  readonly fits: (
    project: ProjectListItem,
    filters: ProjectMatchFilters,
    zone?: Zone | null,
  ) => boolean;
}

/** The stock of one city, by its key (`cityFilterOf`, or a zone's city), or of every city with null. */
export async function projectStock(
  cityKey: string | null,
  context: ToolContext,
): Promise<ProjectStock | null> {
  const [list, primeRules] = await Promise.all([
    liveProjects(cityKey, context).catch(() => null),
    getPrimeRules(),
  ]);
  if (list === null || list.status === "failed") return null;
  const [promotions, extras] = await Promise.all([
    getPromotionLists(),
    getProjectExtras(
      list.projects.map((project) => project.slug),
      !context.signedIn,
    ),
  ]);
  const extraOf = (project: ProjectListItem) => extras.get(project.slug);
  return {
    projects: list.projects,
    extraOf,
    pointOf: (project) => extraOf(project)?.point ?? null,
    kindsOf: (project) => PROPERTY_TYPES.filter((kind) => projectIsKind(extraOf(project), kind)),
    fits: (project, filters, zone = null) =>
      matchesBeforeExtras(project, filters, zone) &&
      fitsAfterExtras(project, extraOf(project), filters, promotions, primeRules),
  };
}

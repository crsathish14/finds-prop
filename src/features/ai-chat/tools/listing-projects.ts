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
import { isTotalPrice } from "./project-facts";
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
  readonly propertyType: string | null;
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
}

/**
 * The price of a project that compares with a home search's budget: a monthly rent for a project for rent (rent per
 * month only), a total price (basic or all inclusive) for a project for sale; null for anything else (a rate per sq
 * ft, a rent per sq ft), which then never meets a budget.
 */
export function comparablePrice(project: ProjectListItem): number | null {
  if (project.price === null) return null;
  if (project.offerType === "rent") {
    return project.priceType === "rent_per_month" ? project.price : null;
  }
  return isTotalPrice(project.priceType) ? project.price : null;
}

/** Whether the offer fits: rent for a rent search, anything but rent for a buy search. */
function offerFits(project: ProjectListItem, listingType: "sale" | "rent" | null): boolean {
  if (listingType === null) return true;
  return listingType === "rent" ? project.offerType === "rent" : project.offerType !== "rent";
}

/**
 * Whether the kind fits. A home search with no property type reads residential projects only; "commercial" reads the
 * commercial ones; apartment, villa and plot read the residential projects of that kind; a house has no project kind.
 * A project whose kind could not be read counts as residential with an unknown property type.
 */
function kindFits(extra: ProjectExtras | undefined, propertyType: string | null): boolean {
  const projectType = extra?.projectType ?? "residential";
  if (propertyType === null) return projectType === "residential";
  if (propertyType === "commercial") return projectType === "commercial";
  if (propertyType === "house") return false;
  return projectType === "residential" && extra?.propertyType === propertyType;
}

/** Every filter but the kind, which needs the extra read. */
function matchesWithoutKind(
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
  if (filters.minPrice !== null || filters.maxPrice !== null) {
    const price = comparablePrice(project);
    if (price === null) return false;
    if (filters.minPrice !== null && price < filters.minPrice) return false;
    if (filters.maxPrice !== null && price > filters.maxPrice) return false;
  }
  return true;
}

/**
 * Whether a project carries a home label (owner, 29 Nov 2026): featured when it carries the Featured label in the chat
 * (a paid tier, ADR-215), Prime by the super admin's Prime amounts (ADR-208), budget by the same amounts as a home's
 * budget label. With no label, every project fits.
 */
function labelFits(
  project: ProjectListItem,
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
    const price = comparablePrice(project);
    if (price === null) return false;
    return (
      price <= (project.offerType === "rent" ? AI_BUDGET_LABEL_MAX.rent : AI_BUDGET_LABEL_MAX.sale)
    );
  }
  return false;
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
  const candidates = list.projects.filter((project) => matchesWithoutKind(project, filters, zone));
  const [promotions, extras] = await Promise.all([
    getPromotionLists(),
    getProjectExtras(
      candidates.map((project) => project.slug),
      !context.signedIn,
    ),
  ]);
  const projects = candidates.filter(
    (project) =>
      kindFits(extras.get(project.slug), filters.propertyType) &&
      labelFits(project, filters.label, promotions, primeRules),
  );
  const now = Date.now();
  return {
    projects,
    primeRules,
    featuresOf: (project) => ({
      ...projectFeatures(project, extras, promotions, now),
      price: comparablePrice(project),
    }),
    pointOf: (project) => extras.get(project.slug)?.point ?? null,
    areaOf: (project) => extras.get(project.slug)?.areaMaxSqft ?? null,
    sortPriceOf: (project, bhk) => {
      if (bhk === null) return comparablePrice(project);
      const sizes = bhkSizes(project.bhkOptions);
      return sizes.length === 1 && sizes[0] === bhk ? comparablePrice(project) : null;
    },
  };
}

/** The listed projects as the narrowing count reads them (`narrow.ts`): their area and BHK sizes. */
export function projectNarrowItems(projects: readonly ProjectListItem[]): NarrowItem[] {
  return projects.map((project) => ({
    locality: project.locality,
    bhks: bhkSizes(project.bhkOptions),
  }));
}

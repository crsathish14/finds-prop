import { fitsBudget, priceSpan, type PriceSpan } from "@/lib/project-price-span";
import { projectIsKind } from "@/lib/project-kind";
import { localityKey } from "@/lib/locality-key";
import { inZone, zoneIn, type Zone } from "@/lib/zone-match";
import type { ProjectFilters } from "./filter-schemas";
import type { ProjectKind } from "./queries";
import type { ProjectListItem } from "./types";
import { bhkSizes } from "./view";

/**
 * The projects page's filters and sort (WEB-BL-019), pure and word-free. The rules for kind, budget, area and zone are
 * the AI chat's own (`src/lib/`), so the page and the chat agree. The list is already one city's, featured first and
 * then the newest; `extras` is the signed-in read of what the list does not carry (`getProjectKinds`).
 */

export interface FilterContext {
  /** By slug. A project with no entry is read as residential with no sizes and no date. */
  readonly extras: ReadonlyMap<string, ProjectKind>;
  /** The zones of the city, for an area that names one ("South Chennai"). */
  readonly zones: readonly Zone[];
  /** The city key, so a direction alone ("South") is read as that city's zone. */
  readonly cityKey?: string | null;
}

function spanOf(
  project: ProjectListItem,
  extras: ReadonlyMap<string, ProjectKind>,
): PriceSpan | null {
  return priceSpan(project, extras.get(project.slug));
}

/** The words of a name for a search: case, spacing and marks do not matter. */
function matchesName(project: ProjectListItem, query: string): boolean {
  const wanted = localityKey(query);
  if (wanted === "") return true;
  return [project.name, project.developerName].some((name) => localityKey(name).includes(wanted));
}

/** The chosen area is a zone's name, or one area: a project's locality must be that area (or inside that zone). */
function inArea(project: ProjectListItem, area: string, context: FilterContext): boolean {
  const zone = zoneIn(context.zones, area, context.cityKey);
  if (zone !== null) return inZone(zone, project.locality);
  return localityKey(project.locality) === localityKey(area);
}

/** With a budget: only a project for sale that has a total, or a rate with a size to estimate from, within it. */
function withinBudget(
  project: ProjectListItem,
  maxPrice: number,
  extras: ReadonlyMap<string, ProjectKind>,
): boolean {
  if (project.offerType === "rent") return false;
  return fitsBudget(spanOf(project, extras), { minPrice: null, maxPrice });
}

/** The projects that meet every filter set, in the list's own order. */
function narrow(
  projects: readonly ProjectListItem[],
  filters: ProjectFilters,
  context: FilterContext,
): ProjectListItem[] {
  const { keyword, area, type, bhk, max, status } = filters;
  return projects.filter(
    (project) =>
      (keyword === undefined || matchesName(project, keyword)) &&
      (area === undefined || inArea(project, area, context)) &&
      (type === undefined || projectIsKind(context.extras.get(project.slug), type)) &&
      (bhk === undefined || bhkSizes(project.bhkOptions).includes(bhk)) &&
      (max === undefined || withinBudget(project, max, context.extras)) &&
      (status === undefined || project.status === status),
  );
}

/** 0 for sale with a figure, 1 for rent with a figure, 2 for no price to compare. */
function priceGroup(project: ProjectListItem, span: PriceSpan | null): number {
  if (span === null) return 2;
  return project.offerType === "rent" ? 1 : 0;
}

/** Newest first; a project with no date goes last. Dates are ISO times, so the text compares as time. */
function byNewest(first: string | null, second: string | null): number {
  if (first === second) return 0;
  if (first === null) return 1;
  if (second === null) return -1;
  return first < second ? 1 : -1;
}

function sorted(
  projects: ProjectListItem[],
  sort: ProjectFilters["sort"],
  extras: ReadonlyMap<string, ProjectKind>,
): ProjectListItem[] {
  if (sort === "featured") return projects;
  const rows = projects.map((project, index) => ({
    project,
    index,
    created: extras.get(project.slug)?.createdAt ?? null,
    span: spanOf(project, extras),
  }));
  const direction = sort === "price_desc" ? -1 : 1;
  rows.sort((first, second) => {
    const order =
      sort === "newest"
        ? byNewest(first.created, second.created)
        : priceGroup(first.project, first.span) - priceGroup(second.project, second.span) ||
          direction * ((first.span?.low ?? 0) - (second.span?.low ?? 0));
    return order || first.index - second.index;
  });
  return rows.map((row) => row.project);
}

/**
 * The projects of the list that meet the filters, in the order asked: "featured" keeps the list's own order, "newest"
 * puts the latest added first, and a price sort puts projects for sale first (by their lowest price or estimate), then
 * rent, then those with no price. Equal projects keep the list's order. The list itself is not changed.
 */
export function filterProjects(
  projects: readonly ProjectListItem[],
  filters: ProjectFilters,
  context: FilterContext,
): ProjectListItem[] {
  return sorted(narrow(projects, filters, context), filters.sort, context.extras);
}

/** Whether the filters or the sort need `getProjectKinds` (kind, sizes and dates); without them the read is skipped. */
export function projectFiltersNeedKinds(filters: ProjectFilters): boolean {
  return filters.type !== undefined || filters.max !== undefined || filters.sort !== "featured";
}

/**
 * What the Area list offers: only the areas that have projects now (one entry for each spelling of the same area), and
 * the zones of the city that hold at least one project. Both in name order.
 */
export function projectAreaOptions(
  projects: readonly ProjectListItem[],
  zones: readonly Zone[],
  cityKey: string,
): { areas: string[]; zones: string[] } {
  const areas = new Map<string, string>();
  for (const project of projects) {
    const key = localityKey(project.locality);
    if (key !== "" && !areas.has(key)) areas.set(key, project.locality.trim());
  }
  const named = zones
    .filter(
      (zone) => zone.city === cityKey && projects.some((project) => inZone(zone, project.locality)),
    )
    .map((zone) => zone.name);
  const byName = (first: string, second: string) => first.localeCompare(second, "en");
  return { areas: [...areas.values()].sort(byName), zones: named.sort(byName) };
}

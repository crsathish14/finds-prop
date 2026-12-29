import { fitsBudget, priceSpan, type PriceSpan } from "@/lib/project-price-span";
import { projectIsKind } from "@/lib/project-kind";
import { localityKey } from "@/lib/locality-key";
import { inZone, zoneIn, type Zone } from "@/lib/zone-match";
import { distanceKm } from "@/lib/distance";
import { DEFAULT_PROJECT_RADIUS_KM, type ProjectFilters } from "./filter-schemas";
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

/** The words of a project's name for a search: case, spacing and marks do not matter. The builder has its own filter. */
function matchesName(project: ProjectListItem, query: string): boolean {
  const wanted = localityKey(query);
  if (wanted === "") return true;
  return localityKey(project.name).includes(wanted);
}

/** Whether a project's locality is the one named: the same name, or one that holds it as whole words ("Anna Nagar East"). */
function sameLocality(locality: string, wanted: string): boolean {
  const have = ` ${localityKey(locality)} `;
  const key = localityKey(wanted);
  return key !== "" && have.includes(` ${key} `);
}

/**
 * The place the visitor chose. A zone's name (typed, or from an old `area=` link) means the areas of that zone. A place
 * picked from the search has a point: a project is in it when its locality has the place's name, or its own point lies
 * within the distance (a project without a point goes by its locality name alone). Any other text is a locality name.
 */
function inPlace(
  project: ProjectListItem,
  filters: ProjectFilters,
  context: FilterContext,
): boolean {
  const { locality, point } = filters;
  if (locality === undefined) return true;
  const zone = zoneIn(context.zones, locality, context.cityKey);
  if (zone !== null) return inZone(zone, project.locality);
  if (sameLocality(project.locality, locality)) return true;
  if (point === undefined) return false;
  const where = context.extras.get(project.slug);
  if (where?.latitude == null || where.longitude == null) return false;
  const radius = filters.radiusKm ?? DEFAULT_PROJECT_RADIUS_KM;
  return distanceKm(point, { lat: where.latitude, lng: where.longitude }) <= radius;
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
  const { keyword, builders, type, bhk, max, status } = filters;
  return projects.filter(
    (project) =>
      (keyword === undefined || matchesName(project, keyword)) &&
      inPlace(project, filters, context) &&
      (builders === undefined ||
        builders.length === 0 ||
        (project.builderId !== undefined && builders.includes(project.builderId))) &&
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
  return (
    filters.type !== undefined ||
    filters.max !== undefined ||
    filters.point !== undefined ||
    filters.sort !== "featured"
  );
}

/** One builder the Builders list offers: its id, its name and how many of the listed projects it has. */
export type ProjectBuilderChoice = { id: string; name: string; count: number };

/**
 * What the Builders list offers: only the builders that have projects in the list (one city's), once each, in name
 * order, with their number of projects. A project whose builder has no id is left out (a list from the database
 * always has one).
 */
export function projectBuilderOptions(
  projects: readonly ProjectListItem[],
): ProjectBuilderChoice[] {
  const builders = new Map<string, ProjectBuilderChoice>();
  for (const project of projects) {
    if (project.builderId === undefined) continue;
    const known = builders.get(project.builderId);
    if (known) known.count += 1;
    else
      builders.set(project.builderId, {
        id: project.builderId,
        name: project.developerName,
        count: 1,
      });
  }
  return [...builders.values()].sort((first, second) =>
    first.name.localeCompare(second.name, "en"),
  );
}

/** The filters without the builder ids the city's list does not offer: a link from another city does not filter on nobody. */
export function withKnownBuilders(
  filters: ProjectFilters,
  options: readonly ProjectBuilderChoice[],
): ProjectFilters {
  if (filters.builders === undefined) return filters;
  const known = filters.builders.filter((id) => options.some((option) => option.id === id));
  const next: ProjectFilters = { ...filters };
  if (known.length === 0) delete next.builders;
  else next.builders = known;
  return next;
}

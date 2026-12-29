"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";
import {
  NO_PROJECT_FILTERS,
  PROGRESS_WORDS,
  KIND_WORDS,
  ProjectFilterRail,
  ProjectFilterSheet,
  type ProjectBuilderOption,
  type ProjectFilterValues,
  type ProjectPlaceField,
} from "@/components/domain/project-filters";
import { ActiveFilters } from "@/components/domain/results-bar";
import { EmptyState } from "@/components/patterns/empty-state";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { formatPrice, type Translate } from "@/lib/format";
import { DEFAULT_PROJECT_SORT, PROJECT_SORTS, type ProjectFilters } from "./filter-schemas";
import { useProjectsNavigation, type ProjectPlaceBox } from "./projects-navigation.client";

/**
 * The parts of the projects page that change its address (WEB-BL-019, R-FE-11): the filter rail (wide screens), the bar
 * above the list (the phone sheet, the count, the sort, the applied chips) and the no-match state. They keep no filters
 * of their own: every choice becomes a new address and the server reads the list again. The Design Lab draws the bar
 * from `ProjectFilterBar` and the rail from the shared component, so nothing there navigates.
 */

const SORT_WORDS = {
  featured: "domain.projectFilters.sortFeatured",
  newest: "domain.filters.sort.newest",
  price_asc: "domain.filters.sort.priceAsc",
  price_desc: "domain.filters.sort.priceDesc",
} as const satisfies Record<ProjectFilters["sort"], string>;

export type ProjectFilterChoices = {
  /** The builders that have projects in the city: only these are offered. */
  builders: readonly ProjectBuilderOption[];
};

/** The shared panel's values for the filters read from the address. */
function valuesOf(filters: ProjectFilters): ProjectFilterValues {
  return {
    keyword: filters.keyword ?? "",
    locality: filters.locality ?? null,
    point: filters.point ?? null,
    radiusKm: filters.radiusKm ?? null,
    builders: filters.builders ?? [],
    type: filters.type ?? null,
    bhk: filters.bhk ?? null,
    max: filters.max ?? null,
    status: filters.status ?? null,
  };
}

/** The filters for some panel values: what is not set is left out, and the sort stays as it was. */
function filtersOf(values: ProjectFilterValues, sort: ProjectFilters["sort"]): ProjectFilters {
  const keyword = values.keyword.trim();
  return {
    sort,
    ...(keyword === "" ? {} : { keyword }),
    ...(values.locality === null ? {} : { locality: values.locality }),
    // A point and a distance mean something only with a place.
    ...(values.locality === null || values.point === null ? {} : { point: values.point }),
    ...(values.locality === null || values.point === null || values.radiusKm === null
      ? {}
      : { radiusKm: values.radiusKm }),
    ...(values.builders.length === 0 ? {} : { builders: values.builders }),
    ...(values.type === null ? {} : { type: values.type }),
    ...(values.bhk === null ? {} : { bhk: values.bhk }),
    ...(values.max === null ? {} : { max: values.max }),
    ...(values.status === null ? {} : { status: values.status }),
  };
}

type AppliedChip = { id: string; label: string };

/** A builder's chip is "builder:" and the id, so taking it off knows which one. */
const BUILDER_CHIP = "builder:";

/** The chips of the filters that are set, in the order of the panel. */
function appliedChips(
  filters: ProjectFilters,
  translate: Translate,
  locale: string,
  builders: readonly ProjectBuilderOption[] = [],
): AppliedChip[] {
  const chips: AppliedChip[] = [];
  if (filters.keyword !== undefined) chips.push({ id: "keyword", label: filters.keyword });
  if (filters.locality !== undefined) chips.push({ id: "locality", label: filters.locality });
  for (const id of filters.builders ?? []) {
    const builder = builders.find((option) => option.id === id);
    if (builder) chips.push({ id: `${BUILDER_CHIP}${id}`, label: builder.name });
  }
  if (filters.type !== undefined)
    chips.push({ id: "type", label: translate(KIND_WORDS[filters.type]) });
  if (filters.bhk !== undefined) {
    chips.push({ id: "bhk", label: translate("property.bhk", { count: filters.bhk }) });
  }
  if (filters.max !== undefined) {
    chips.push({
      id: "max",
      label: translate("domain.searchCard.budget.upTo", {
        amount: formatPrice(translate, locale, filters.max),
      }),
    });
  }
  if (filters.status !== undefined) {
    chips.push({ id: "status", label: translate(PROGRESS_WORDS[filters.status]) });
  }
  return chips;
}

type BarProps = {
  /** What is applied now. */
  values: ProjectFilterValues;
  sort: ProjectFilters["sort"];
  /** How many projects the filters leave. */
  count: number;
  choices: ProjectFilterChoices;
  /** The place search box for the phone sheet (the page gives it; the Design Lab leaves it out). */
  placeField?: ProjectPlaceField | undefined;
  onApply: (values: ProjectFilterValues) => void;
  onSort: (sort: ProjectFilters["sort"]) => void;
  onRemove: (id: string) => void;
  onClearAll: () => void;
  chips: readonly AppliedChip[];
  pending?: boolean;
};

/**
 * The bar above the list: the Filters button below 1024 px, the count, the sort, the applied chips with Clear all, and
 * the note about a budget. Controlled: values in, choices out.
 */
export function ProjectFilterBar({
  values,
  sort,
  count,
  choices,
  placeField,
  onApply,
  onSort,
  onRemove,
  onClearAll,
  chips,
  pending = false,
}: BarProps) {
  const translate = useTranslations();
  const sortId = useId();
  return (
    <div data-slot="project-filter-bar" aria-busy={pending} className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="lg:hidden">
          <ProjectFilterSheet
            values={values}
            onApply={onApply}
            builders={choices.builders}
            placeField={placeField}
          />
        </div>
        <Text as="p" role="status" tone="muted" className="font-semibold">
          {translate("projects.list.count", { count })}
        </Text>
        <div className="ml-auto flex min-w-0 items-center justify-end gap-3">
          <label
            htmlFor={sortId}
            className="sr-only text-small font-semibold whitespace-nowrap text-muted md:not-sr-only"
          >
            {translate("domain.filters.sortLabel")}
          </label>
          <div className="w-44 min-w-0 md:w-52">
            <Select
              id={sortId}
              value={sort}
              onChange={(event) => {
                const next = PROJECT_SORTS.find((option) => option === event.target.value);
                onSort(next ?? DEFAULT_PROJECT_SORT);
              }}
            >
              {PROJECT_SORTS.map((option) => (
                <option key={option} value={option}>
                  {translate(SORT_WORDS[option])}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>
      <ActiveFilters filters={chips} onRemove={onRemove} onClearAll={onClearAll} />
      {values.max !== null ? (
        <Text tone="muted" className="text-small">
          {translate("projects.list.budgetNote")}
        </Text>
      ) : null}
    </div>
  );
}

/** Without the chip's filter. */
function without(filters: ProjectFilters, id: string): ProjectFilters {
  const next = { ...filters };
  if (id === "keyword") delete next.keyword;
  if (id === "locality") {
    delete next.locality;
    delete next.point;
    delete next.radiusKm;
  }
  if (id.startsWith(BUILDER_CHIP)) {
    const left = (next.builders ?? []).filter(
      (builder) => builder !== id.slice(BUILDER_CHIP.length),
    );
    if (left.length === 0) delete next.builders;
    else next.builders = left;
  }
  if (id === "type") delete next.type;
  if (id === "bhk") delete next.bhk;
  if (id === "max") delete next.max;
  if (id === "status") delete next.status;
  return next;
}

/** The place box for the rail (every change reloads the list) or the sheet (a draft until Show is pressed). */
function placeFieldFor(
  PlaceBox: ProjectPlaceBox | undefined,
  applyWhileTyping: boolean,
): ProjectPlaceField | undefined {
  if (PlaceBox === undefined) return undefined;
  return function ProjectPlaceBoxField(field) {
    return <PlaceBox {...field} applyWhileTyping={applyWhileTyping} />;
  };
}

/** The filter panel beside the list on a wide screen (hidden below 1024 px). */
export function ProjectsRail({ choices }: { choices: ProjectFilterChoices }) {
  const { filters, go, placeBox } = useProjectsNavigation();
  return (
    <ProjectFilterRail
      values={valuesOf(filters)}
      onChange={(values) => go(filtersOf(values, filters.sort))}
      onClearAll={() => go(filtersOf(NO_PROJECT_FILTERS, filters.sort))}
      builders={choices.builders}
      placeField={placeFieldFor(placeBox, false)}
      className="hidden lg:flex"
    />
  );
}

/** The bar above the list, joined to the address. */
export function ProjectsToolbar({
  choices,
  count,
}: {
  choices: ProjectFilterChoices;
  count: number;
}) {
  const translate = useTranslations() as unknown as Translate;
  const locale = useLocale();
  const { filters, go, pending, placeBox } = useProjectsNavigation();
  return (
    <ProjectFilterBar
      values={valuesOf(filters)}
      sort={filters.sort}
      count={count}
      choices={choices}
      placeField={placeFieldFor(placeBox, true)}
      chips={appliedChips(filters, translate, locale, choices.builders)}
      pending={pending}
      onApply={(values) => go(filtersOf(values, filters.sort), "push")}
      onSort={(sort) => go({ ...filters, sort })}
      onRemove={(id) => go(without(filters, id))}
      onClearAll={() => go(filtersOf(NO_PROJECT_FILTERS, filters.sort))}
    />
  );
}

/** "No projects match these filters", with Clear all. The city's "coming soon" state is a different one. */
export function ProjectsNoMatch() {
  const translate = useTranslations();
  const { filters, go } = useProjectsNavigation();
  return (
    <div role="status" data-slot="projects-no-match">
      <EmptyState
        as="h2"
        title={translate("projects.list.noMatch.title")}
        description={translate("projects.list.noMatch.body")}
      >
        <Button variant="primary" onClick={() => go(filtersOf(NO_PROJECT_FILTERS, filters.sort))}>
          {translate("domain.filters.clearAll")}
        </Button>
      </EmptyState>
    </div>
  );
}

export { appliedChips, filtersOf, valuesOf, without };

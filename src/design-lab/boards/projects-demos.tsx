"use client";

import { ProjectCard, type ProjectCardData } from "@/components/domain/project-card";
import { ProjectFilterRail, type ProjectFilterValues } from "@/components/domain/project-filters";
import { EmptyState } from "@/components/patterns/empty-state";
import { Button } from "@/components/ui/button";
import { ProjectFilterBar } from "@/features/projects/project-filter-controls.client";
import { ProjectsScreen } from "@/features/projects/projects-screen";
import { ProjectsSkeleton } from "@/features/projects/projects-skeleton";
import { Specimen } from "../frame";
import { ProjectsListLoading } from "@/features/projects/projects-navigation.client";
import { PROJECT_BUILDERS } from "./domain-demos-project-filters";

const PICTURES = "/design-lab/listings";

/** Sample projects: the first has everything, the fourth has no picture and no price, the last two are a plot priced per sq ft and an office for rent. */
const PROJECTS: ProjectCardData[] = [
  {
    href: "#project-1",
    name: "Kadal Vista",
    developerName: "Kadal Homes",
    locality: "OMR Navalur",
    city: "",
    priceRupees: 78_00_000,
    priceType: "basic",
    bedrooms: [2, 3],
    status: "under_construction",
    featured: true,
    cover: { src: `${PICTURES}/home-a.svg`, alt: "Kadal Vista" },
  },
  {
    href: "#project-2",
    name: "Nila Grove",
    developerName: "Nila Habitats",
    locality: "Medavakkam",
    city: "",
    priceRupees: 62_00_000,
    priceType: "basic",
    bedrooms: [1, 2],
    status: "new_launch",
    cover: { src: `${PICTURES}/home-b.svg`, alt: "Nila Grove" },
  },
  {
    href: "#project-3",
    name: "Olive Residency",
    developerName: "Olive Builders",
    locality: "Porur",
    city: "",
    priceRupees: 1_05_00_000,
    priceType: "basic",
    bedrooms: [3],
    status: "ready_to_move",
    cover: { src: `${PICTURES}/home-c.svg`, alt: "Olive Residency" },
  },
  {
    href: "#project-4",
    name: "Sea Breeze Towers",
    developerName: "Marina Group",
    locality: "Velachery",
    city: "",
    cover: null,
  },
  {
    href: "/projects/thendral-gardens",
    name: "Thendral Gardens",
    developerName: "Thendral Estates",
    locality: "Tambaram",
    city: "",
    priceRupees: 2_450,
    priceType: "per_sqft",
    bedrooms: [],
    status: "ready_to_move",
    cover: null,
  },
  {
    href: "/projects/marina-trade-centre",
    name: "Marina Trade Centre",
    developerName: "Marina Group",
    locality: "Anna Nagar",
    city: "",
    priceRupees: 85,
    priceType: "rent_per_sqft_month",
    offerType: "rent",
    bedrooms: [],
    status: "new_launch",
    cover: null,
  },
];

const FRAME = "w-full rounded-xl border border-line bg-canvas";

const FILTERED: ProjectFilterValues = {
  keyword: "",
  locality: "Navalur",
  point: { lat: 12.8449, lng: 80.2266 },
  radiusKm: 5,
  builders: ["kadal"],
  type: null,
  bhk: 2,
  max: 1_50_00_000,
  status: null,
};

/** The filter rail and bar as the page draws them; nothing in them navigates. */
function filterParts(values: ProjectFilterValues, count: number, pending = false) {
  const nothing = () => undefined;
  return {
    rail: (
      <ProjectFilterRail
        values={values}
        onChange={nothing}
        onClearAll={nothing}
        builders={PROJECT_BUILDERS}
        className="hidden lg:flex"
      />
    ),
    toolbar: (
      <ProjectFilterBar
        values={values}
        sort="featured"
        count={count}
        choices={{ builders: PROJECT_BUILDERS }}
        pending={pending}
        chips={[
          ...(values.locality === null ? [] : [{ id: "locality", label: values.locality }]),
          ...values.builders.flatMap((id) => {
            const builder = PROJECT_BUILDERS.find((option) => option.id === id);
            return builder ? [{ id: `builder:${id}`, label: builder.name }] : [];
          }),
          ...(values.bhk === null ? [] : [{ id: "bhk", label: `${values.bhk} BHK` }]),
          ...(values.max === null ? [] : [{ id: "max", label: "Up to ₹1.5 Cr" }]),
        ]}
        onApply={nothing}
        onSort={nothing}
        onRemove={nothing}
        onClearAll={nothing}
      />
    ),
  };
}

function Screen({
  status = "ok",
  count,
  regionName,
  filters,
  noMatch = false,
}: {
  status?: "ok" | "failed";
  count: number;
  regionName?: string;
  filters?: ProjectFilterValues;
  noMatch?: boolean;
}) {
  return (
    <div className={FRAME}>
      <ProjectsScreen
        status={status}
        titleAs="h2"
        preview
        browseHref="#homes"
        {...(regionName === undefined ? {} : { regionName })}
        {...(filters === undefined ? {} : filterParts(filters, count))}
        {...(noMatch
          ? {
              noMatch: (
                <EmptyState
                  as="h2"
                  title="No projects match these filters"
                  description="Try removing a filter."
                >
                  <Button variant="primary">Clear all</Button>
                </EmptyState>
              ),
            }
          : {})}
        cards={PROJECTS.slice(0, count).map((project) => (
          <ProjectCard key={project.href} project={project} />
        ))}
      />
    </div>
  );
}

/** The projects page in its states: with projects, with none, failed to load, and loading. */
export function ProjectsPageDemo() {
  return (
    <div className="flex flex-col gap-14">
      <Specimen
        label="Four projects, with the region from the site content: the last has no picture, price or status"
        className="w-full"
      >
        <Screen count={4} regionName="Chennai" />
      </Specimen>
      <Specimen
        label="Six projects: a plot priced per sq ft and a commercial office for rent (with the For rent tag and a rent price type) after the four above"
        className="w-full"
      >
        <Screen count={6} regionName="Chennai" />
      </Specimen>
      <Specimen
        label="Filtered: the rail on a wide screen (1024 px and up), the Filters button on a phone, the count, the sort, the applied chips and the budget note"
        className="w-full"
      >
        <Screen count={3} regionName="Chennai" filters={FILTERED} />
      </Specimen>
      <Specimen
        label="Filters that match nothing: No projects match these filters, with Clear all"
        className="w-full"
      >
        <Screen count={0} regionName="Chennai" filters={FILTERED} noMatch />
      </Specimen>
      <Specimen
        label="Filtering: a filter, chip, sort or Clear all change shows loading cards at once, while the new list is on its way"
        className="w-full"
      >
        <div className={FRAME}>
          <div className="grid gap-8 p-6 lg:grid-cols-[17.5rem_minmax(0,1fr)]">
            <div className="hidden self-start lg:block">{filterParts(FILTERED, 3, true).rail}</div>
            <div className="flex min-w-0 flex-col gap-5">
              {filterParts(FILTERED, 3, true).toolbar}
              <ProjectsListLoading />
            </div>
          </div>
        </div>
      </Specimen>
      <Specimen label="One project, with no region name in the site content" className="w-full">
        <Screen count={1} />
      </Specimen>
      <Specimen label="No projects yet: coming soon, with one way on" className="w-full">
        <Screen count={0} regionName="Chennai" />
      </Specimen>
      <Specimen label="The projects could not be loaded: Try again" className="w-full">
        <Screen status="failed" count={0} regionName="Chennai" />
      </Specimen>
      <Specimen label="Loading" className="w-full">
        <div className={FRAME}>
          <ProjectsSkeleton />
        </div>
      </Specimen>
    </div>
  );
}

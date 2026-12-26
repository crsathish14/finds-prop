"use client";

import { useState } from "react";
import {
  NO_PROJECT_FILTERS,
  ProjectFilterFields,
  ProjectFilterRail,
  ProjectFilterSheet,
  type ProjectFilterValues,
} from "@/components/domain/project-filters";
import { Text } from "@/components/ui/text";
import { Specimen } from "../frame";

/** Builders of the projects in the sample list, as the page would give them: only builders that have projects. */
export const PROJECT_BUILDERS = [
  { id: "kadal", name: "Kadal Homes", count: 4 },
  { id: "marina", name: "Marina Group", count: 2 },
  { id: "nila", name: "Nila Habitats", count: 1 },
  { id: "olive", name: "Olive Builders", count: 3 },
  { id: "thendral", name: "Thendral Estates", count: 1 },
];

const FILLED: ProjectFilterValues = {
  keyword: "Kadal",
  locality: "Velachery",
  point: { lat: 12.9791, lng: 80.2212 },
  radiusKm: 10,
  builders: ["kadal", "olive"],
  type: "apartment",
  bhk: 3,
  max: 1_50_00_000,
  status: "under_construction",
};

function RailHost({ initial }: { initial: ProjectFilterValues }) {
  const [values, setValues] = useState(initial);
  return (
    <ProjectFilterRail
      values={values}
      onChange={setValues}
      onClearAll={() => setValues(NO_PROJECT_FILTERS)}
      builders={PROJECT_BUILDERS}
    />
  );
}

const RAIL_WIDTH = "w-70 max-w-full";

export function ProjectFilterRailDemo() {
  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-wrap items-start gap-x-8 gap-y-8">
        <Specimen label="Name, a place with its distance, two builders, apartment, 3 BHK, up to ₹1.5 Cr, under construction">
          <div className={RAIL_WIDTH}>
            <RailHost initial={FILLED} />
          </div>
        </Specimen>
        <Specimen label="Nothing set: every field at its default">
          <div className={RAIL_WIDTH}>
            <RailHost initial={NO_PROJECT_FILTERS} />
          </div>
        </Specimen>
        <Specimen label="A locality typed as text, or a zone's name, has no point: no distance choice">
          <div className={RAIL_WIDTH}>
            <RailHost
              initial={{
                ...NO_PROJECT_FILTERS,
                locality: "South Chennai",
                type: "plot",
                status: "ready_to_move",
              }}
            />
          </div>
        </Specimen>
      </div>
      <Text tone="muted">
        Every choice applies at once; the name search applies on Enter or when the box is left. The
        Locality box is the resale page place search (here a plain text box stands in, so nothing
        calls the route); a picked place adds the Search within distances. Builders is a list to
        tick, narrowed by typing, with a chip for each one chosen. Clear all resets every field and
        leaves the sort as it was. Sort, the count and the applied chips are in the bar above the
        list. The page shows the rail from 1024 px; below that the Filters button opens the sheet.
      </Text>
    </div>
  );
}

function SheetHost({ initial }: { initial: ProjectFilterValues }) {
  const [values, setValues] = useState(initial);
  return <ProjectFilterSheet values={values} onApply={setValues} builders={PROJECT_BUILDERS} />;
}

export function ProjectFilterSheetDemo() {
  const [draft, setDraft] = useState<ProjectFilterValues>(FILLED);
  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-wrap items-start gap-x-8 gap-y-6">
        <Specimen label="Nothing set: a plain Filters button (press it to open the real sheet)">
          <SheetHost initial={NO_PROJECT_FILTERS} />
        </Specimen>
        <Specimen label="Seven filters set: the count is on the button and in its name">
          <SheetHost initial={FILLED} />
        </Specimen>
      </div>
      <Specimen label="The fields inside the sheet, drawn here so they can be compared (the real sheet opens over the page)">
        <div className="w-full max-w-sm rounded-xl border border-line bg-surface p-6">
          <ProjectFilterFields
            liveSearch
            values={draft}
            onChange={setDraft}
            builders={PROJECT_BUILDERS}
          />
        </div>
      </Specimen>
      <Text tone="muted">
        The sheet keeps its choices until Show projects is pressed; closing it any other way throws
        them away. Clear all resets the fields and leaves the sheet open.
      </Text>
    </div>
  );
}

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

/** Areas of the projects in the sample list, as the page would give them. */
export const PROJECT_AREAS = ["Adyar", "Medavakkam", "Navalur", "Porur", "Tambaram", "Velachery"];
export const PROJECT_ZONES = ["OMR", "South Chennai"];

const FILLED: ProjectFilterValues = {
  keyword: "Kadal",
  area: "South Chennai",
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
      areas={PROJECT_AREAS}
      zones={PROJECT_ZONES}
      allAreasLabel="All areas"
    />
  );
}

const RAIL_WIDTH = "w-70 max-w-full";

export function ProjectFilterRailDemo() {
  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-wrap items-start gap-x-8 gap-y-8">
        <Specimen label="Name, zone, apartment, 3 BHK, up to ₹1.5 Cr, under construction">
          <div className={RAIL_WIDTH}>
            <RailHost initial={FILLED} />
          </div>
        </Specimen>
        <Specimen label="Nothing set: every field at its default">
          <div className={RAIL_WIDTH}>
            <RailHost initial={NO_PROJECT_FILTERS} />
          </div>
        </Specimen>
        <Specimen label="An area from the address that has no project now is kept in the list">
          <div className={RAIL_WIDTH}>
            <RailHost
              initial={{
                ...NO_PROJECT_FILTERS,
                area: "Anna Nagar",
                type: "plot",
                status: "ready_to_move",
              }}
            />
          </div>
        </Specimen>
      </div>
      <Text tone="muted">
        Every choice applies at once; the name search applies on Enter or when the box is left.
        Clear all resets every field and leaves the sort as it was. Sort, the count and the applied
        chips are in the bar above the list. The page shows the rail from 1024 px; below that the
        Filters button opens the sheet.
      </Text>
    </div>
  );
}

function SheetHost({ initial }: { initial: ProjectFilterValues }) {
  const [values, setValues] = useState(initial);
  return (
    <ProjectFilterSheet
      values={values}
      onApply={setValues}
      areas={PROJECT_AREAS}
      zones={PROJECT_ZONES}
      allAreasLabel="All areas"
    />
  );
}

export function ProjectFilterSheetDemo() {
  const [draft, setDraft] = useState<ProjectFilterValues>(FILLED);
  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-wrap items-start gap-x-8 gap-y-6">
        <Specimen label="Nothing set: a plain Filters button (press it to open the real sheet)">
          <SheetHost initial={NO_PROJECT_FILTERS} />
        </Specimen>
        <Specimen label="Six filters set: the count is on the button and in its name">
          <SheetHost initial={FILLED} />
        </Specimen>
      </div>
      <Specimen label="The fields inside the sheet, drawn here so they can be compared (the real sheet opens over the page)">
        <div className="w-full max-w-sm rounded-xl border border-line bg-surface p-6">
          <ProjectFilterFields
            liveSearch
            values={draft}
            onChange={setDraft}
            areas={PROJECT_AREAS}
            zones={PROJECT_ZONES}
            allAreasLabel="All areas"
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

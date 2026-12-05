import { ExploreCanvas, planCity, SAMPLE_PROJECTS } from "@/features/explore";
import type { ReactNode } from "react";
import { Specimen } from "../frame";

/**
 * The 3D engine of "Explore in 3D" (ADR-234) with fictional projects: the city with every kind of site, one builder's
 * sites, and close views of a tower project, villas and a plotted layout, at the strong and weak quality levels.
 * Drag to turn, pinch or wheel to zoom. Without WebGL each view shows a line saying so.
 */

const CITY = planCity(SAMPLE_PROJECTS, "chennai");

/** The id of the sample project at `index` (the list is fixed, so it is always there). */
function sampleId(index: number): string {
  return SAMPLE_PROJECTS[index]?.id ?? "";
}

const NO_3D = <p className="p-4 text-small text-muted">This browser cannot draw 3D.</p>;

function View({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Specimen label={label} className="w-full">
      <div className="aspect-video w-full overflow-hidden rounded-lg border border-line bg-canvas">
        {children}
      </div>
    </Specimen>
  );
}

export function ExploreEngineDemo() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <View label="City, every site (strong)">
        <ExploreCanvas
          plan={CITY}
          label="A 3D city of sample projects"
          quality="strong"
          fallback={NO_3D}
        />
      </View>
      <View label="One builder's sites">
        <ExploreCanvas
          plan={CITY}
          view={{ projectIds: [sampleId(0), sampleId(1)] }}
          label="The sites of Sample Builder A"
          quality="strong"
          fallback={NO_3D}
        />
      </View>
      <View label="Towers: 3 towers, G + 18, pool, cars">
        <ExploreCanvas
          plan={CITY}
          view={{ projectIds: [sampleId(0)], polar: 1.15 }}
          label="Sea Breeze Towers up close"
          quality="strong"
          fallback={NO_3D}
        />
      </View>
      <View label="Villas, under construction (crane)">
        <ExploreCanvas
          plan={CITY}
          view={{ projectIds: [sampleId(1)], polar: 1.0 }}
          label="Palm Court Villas up close"
          quality="strong"
          fallback={NO_3D}
        />
      </View>
      <View label="Plotted layout, new launch (site board)">
        <ExploreCanvas
          plan={CITY}
          view={{ projectIds: [sampleId(2)], polar: 0.9 }}
          label="Green Acres Layout up close"
          quality="strong"
          fallback={NO_3D}
        />
      </View>
      <View label="City at the weak level (no shadows, no detail)">
        <ExploreCanvas
          plan={CITY}
          label="The same city drawn simply"
          quality="weak"
          fallback={NO_3D}
        />
      </View>
    </div>
  );
}

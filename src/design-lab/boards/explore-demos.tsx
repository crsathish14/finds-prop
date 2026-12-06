import {
  ExploreCanvas,
  ExploreWorld,
  planCity,
  SAMPLE_CHENNAI,
  SAMPLE_ELEVATION_PROJECT,
  SAMPLE_PROJECTS,
  type ExploreFloor,
  type ExploreProject,
  type ExploreStep,
} from "@/features/explore";
import type { ReactNode } from "react";
import { Specimen } from "../frame";

/**
 * The 3D engine of "Explore in 3D" (ADR-234) with fictional projects: the city with every kind of site, one builder's
 * sites in the evening (lit windows, street lights and lit names, strong level only), and close views of a tower project (with
 * the builder's name on each roof), villas
 * and a building drawn from its description (ADR-237), at the strong and weak quality levels. Only the tower view shows the real-looking finish (sky
 * reflections, soft corner shadows); the other views keep the plain look, so the board's picture stays within its time
 * limit.
 * Drag to turn, pinch or wheel to zoom. Without WebGL each view shows a line saying so.
 */

const CITY = planCity(SAMPLE_PROJECTS, "chennai");
/** The sample building description (ADR-237) on its own, so its view shows only it. */
const DESCRIBED = planCity([SAMPLE_ELEVATION_PROJECT], "chennai");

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
      <View label="City, every site (strong, plain look to keep the board quick)">
        <ExploreCanvas
          plan={CITY}
          label="A 3D city of sample projects"
          quality="strong"
          finish={false}
          fallback={NO_3D}
        />
      </View>
      <View label="One builder's sites in the evening (strong only): lit windows, street lights and the builder's name lit on the towers">
        <ExploreCanvas
          plan={CITY}
          view={{ projectIds: [sampleId(0), sampleId(1)] }}
          label="The sites of Sample Builder A in the evening"
          quality="strong"
          evening
          finish={false}
          fallback={NO_3D}
        />
      </View>
      <View label="Towers with the real-looking finish (strong only): glass reflecting the sky, soft shadows at the buildings' feet; 3 towers, G + 18, the builder's name on each roof, cars, and the amenities their list names: pool, clubhouse, jogging track, tennis court, play area">
        <ExploreCanvas
          plan={CITY}
          view={{ projectIds: [sampleId(0)], polar: 0.8 }}
          label="Sea Breeze Towers and their amenities up close"
          quality="strong"
          fallback={NO_3D}
        />
      </View>
      <View label="Villas, under construction (crane), with a clubhouse, pool and play area (plain look, to keep the board quick)">
        <ExploreCanvas
          plan={CITY}
          view={{ projectIds: [sampleId(1)], polar: 1.0 }}
          label="Palm Court Villas up close"
          quality="strong"
          finish={false}
          fallback={NO_3D}
        />
      </View>
      <View label="A building drawn from its description (G + 3 on stilts): window with sunshade, two-floor balcony frame with a tree screen, wood-look boards, a wood box on the top floor, overhanging roof with planters, compound wall with a slatted gate (plain look, to keep the board quick)">
        <ExploreCanvas
          plan={DESCRIBED}
          view={{ projectIds: [SAMPLE_ELEVATION_PROJECT.id], polar: 1.2 }}
          label="A sample building drawn from its description up close"
          quality="strong"
          finish={false}
          fallback={NO_3D}
        />
      </View>
      <View label="City at the weak level (no shadows, no detail, plain sky and materials)">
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

const BUILDER_A = SAMPLE_PROJECTS[0]?.builderId ?? "";
const TOWERS = SAMPLE_PROJECTS[0]?.slug ?? null;
const CITY_STEP: ExploreStep = {
  city: "chennai",
  pick: null,
  builder: null,
  project: null,
  floors: false,
};
const ALT = "A 3D city of sample projects";

/** Fictional floors for the sample tower project: some free, some on hold, some sold, one unknown (floor 7). */
const FLOORS: ExploreFloor[] = Array.from({ length: 18 }, (_, index) => {
  const floor = index + 1;
  const available = floor % 4 === 0 ? 0 : floor % 3;
  const hold = floor % 5 === 0 ? 1 : 0;
  return {
    floor,
    available,
    hold,
    sold: 4 - available - hold,
    bhk: floor > 12 ? [3] : [2, 3],
    areaMinSqft: 1080,
    areaMaxSqft: floor > 12 ? 1640 : 1420,
    facings: ["East", "North"],
  };
}).filter((floor) => floor.floor !== 7);

/** One view of the page's world, starting at `start`. */
function StepView({
  label,
  start,
  guest = false,
  projects = SAMPLE_PROJECTS,
  distance = 1,
  quality = "strong",
}: {
  label: string;
  start: ExploreStep;
  guest?: boolean;
  projects?: ExploreProject[];
  distance?: number;
  /** The step 6 views show tags and clouds, not detail: they draw at the weak level, which keeps CI's picture quick. */
  quality?: "strong" | "weak";
}) {
  return (
    <Specimen label={label} className="w-full">
      <div className="aspect-video w-full overflow-hidden rounded-lg border border-line">
        <ExploreWorld
          projects={projects}
          cityKey="chennai"
          step={start}
          showTags={!guest}
          floors={FLOORS}
          projectBase="/projects"
          quality={quality}
          label={ALT}
          hint={null}
          fallback={NO_3D}
          still
          distance={distance}
        />
      </div>
    </Specimen>
  );
}

/**
 * The /explore page's world (ADR-235), each view starting at one step; taps move it on as on the page, without an
 * address. The guest's city shows no names.
 */
export function ExplorePageDemo() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <StepView label="City: one tag per builder, area names" start={CITY_STEP} />
      <StepView label="Builder picked: the others sink" start={{ ...CITY_STEP, pick: BUILDER_A }} />
      <StepView
        label="Builder's world: one tag per project"
        start={{ ...CITY_STEP, builder: BUILDER_A }}
      />
      <StepView
        label="Project in focus: area, status, Enquire"
        start={{ ...CITY_STEP, builder: BUILDER_A, project: TOWERS }}
      />
      <StepView
        label="Floors open: free flats glow"
        start={{ ...CITY_STEP, builder: BUILDER_A, project: TOWERS, floors: true }}
      />
      <StepView label="Guest's city: no names (sign-in on the first tap)" start={CITY_STEP} guest />
      <StepView
        label="Many builders, far out, laid out like Chennai: area names, sponsored and featured builders only (closer, every builder's tag); the shore makes room for seaside sites"
        start={CITY_STEP}
        projects={SAMPLE_CHENNAI}
        quality="weak"
      />
      <StepView
        label="Zoomed far out: in the clouds, the other city offered"
        start={CITY_STEP}
        distance={10}
        quality="weak"
      />
    </div>
  );
}

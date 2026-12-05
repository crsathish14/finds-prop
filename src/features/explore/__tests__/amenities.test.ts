import { BoxGeometry, CylinderGeometry, Group, MeshStandardMaterial } from "three";
import { describe, expect, it } from "vitest";
import { madeUpCity } from "../made-up";
import {
  AMENITY_KINDS,
  EDGE_MARGIN,
  amenityKindOf,
  amenityKinds,
  type AmenityKind,
} from "../plan/amenities";
import { planSite, type BoxPlan, type SitePlan } from "../plan/shape";
import { SAMPLE_CHENNAI, SAMPLE_PROJECTS } from "../sample";
import { Batches } from "../scene/batches";
import { readPalette } from "../scene/colours";
import { AMENITY_KITS } from "../scene/kits/amenities";
import type { KitContext } from "../scene/kits/kit";
import type { Kitbag } from "../scene/materials";
import type { ExploreProject } from "../types";

const sample = (slug: string): ExploreProject => {
  const found = SAMPLE_PROJECTS.find((one) => one.slug === slug);
  if (!found) throw new Error(slug);
  return found;
};

const EVERY_KIND = [
  "Swimming Pool",
  "Gym",
  "Children's Play Area",
  "Jogging Track",
  "Tennis Court",
];

describe("UT-explore-amenity-names: free-text amenity names to the kinds the scene draws (plan step 7)", () => {
  it.each([
    ["Swimming Pool", "pool"],
    ["swimming pool", "pool"],
    ["Kids' Pool", "pool"],
    ["Infinity pool", "pool"],
    ["Gym", "clubhouse"],
    ["Gymnasium", "clubhouse"],
    ["Fitness Centre", "clubhouse"],
    ["Clubhouse", "clubhouse"],
    ["Club House", "clubhouse"],
    ["Children's play area", "play"],
    ["Children's park", "play"],
    ["Kids play area", "play"],
    ["Play Area", "play"],
    ["Playground", "play"],
    ["Jogging track", "track"],
    ["Walking Track", "track"],
    ["Walking path", "track"],
    ["Jogging", "track"],
    ["Tennis Court", "court"],
    ["Badminton Court", "court"],
    ["Basketball", "court"],
    ["Multi-purpose court", "court"],
    ["Sports court", "court"],
  ] as const)("draws %s as %s", (name, kind) => {
    expect(amenityKindOf(name)).toBe(kind);
  });

  it.each([
    "Security",
    "Power backup",
    "Lift",
    "Parking",
    "Rainwater harvesting",
    "Car pool",
    "Pool table",
    "Table tennis",
    "Food court",
    "Badminton hall",
    "Landscaped garden",
    "Cafeteria",
    "",
    "   ",
  ])("draws nothing for %j", (name) => {
    expect(amenityKindOf(name)).toBeNull();
  });

  it("asks for each kind once, in placing order, and leaves unknown names out", () => {
    expect(
      amenityKinds(["Gym", "Clubhouse", "Security", "Swimming pool", "Kids pool", "Jogging track"]),
    ).toEqual(["track", "pool", "clubhouse"]);
    expect(amenityKinds([])).toEqual([]);
    expect(amenityKinds(["Lift", "CCTV"])).toEqual([]);
  });
});

/** The drawn extent of everything an amenity must keep clear of (towers with balconies, villas with porches...). */
function obstacles(plan: SitePlan): { what: string; box: BoxPlan }[] {
  const front = plan.depth / 2;
  const grown = (box: BoxPlan, margin: number): BoxPlan => ({
    ...box,
    width: box.width + margin * 2,
    depth: box.depth + margin * 2,
  });
  return [
    ...plan.towers.map((box) => ({ what: "tower", box: grown(box, 3) })),
    ...plan.villas.map((box) => ({ what: "villa", box: grown(box, 3.6) })),
    ...plan.plots.map((box) => ({ what: "plot", box })),
    ...plan.roads.map((box) => ({ what: "road", box })),
    ...(plan.lowBlock ? [{ what: "block", box: plan.lowBlock }] : []),
    ...plan.cars.map((car) => ({
      what: "car",
      box: { east: car.east, south: car.south, width: 4.6, depth: 4.6 },
    })),
    // The entrance and front grounds of step 7b: hedges, benches, the cabin and the drive.
    ...(plan.boundary === "wall"
      ? [
          {
            what: "front grounds",
            box: { east: 0, south: front - 2, width: plan.width, depth: 4 },
          },
          {
            what: "drive",
            box: {
              east: 0,
              south: front - Math.min(plan.depth * 0.3, 18) / 2,
              width: plan.gate.width,
              depth: Math.min(plan.depth * 0.3, 18),
            },
          },
        ]
      : []),
    ...(plan.crane
      ? [
          {
            what: "crane",
            box: { east: plan.crane.east, south: plan.crane.south, width: 4, depth: 4 },
          },
        ]
      : []),
    ...(plan.board
      ? [
          {
            what: "board",
            box: { east: plan.board.east, south: plan.board.south, width: 3, depth: 1 },
          },
        ]
      : []),
  ];
}

function overlap(first: BoxPlan, second: BoxPlan): boolean {
  return (
    Math.abs(first.east - second.east) < (first.width + second.width) / 2 &&
    Math.abs(first.south - second.south) < (first.depth + second.depth) / 2
  );
}

/** Every kind of site, at small and large sizes, with every amenity listed. */
const SITES: ExploreProject[] = [
  ...SAMPLE_PROJECTS,
  ...SAMPLE_CHENNAI,
  ...SAMPLE_PROJECTS.flatMap((project) => [
    { ...project, amenities: EVERY_KIND },
    { ...project, amenities: EVERY_KIND, totalUnits: 8, towerCount: 1, floorCount: 4 },
    { ...project, amenities: EVERY_KIND, totalUnits: 400, status: "under_construction" as const },
  ]),
];

describe("UT-explore-amenity-place: amenities stand on the site's open ground (plan step 7)", () => {
  it("draws exactly the listed kinds it knows, on every kind of walled or plotted site", () => {
    for (const project of SITES) {
      const plan = planSite(project);
      const wanted = plan.kind === "vacant_land" ? [] : amenityKinds(project.amenities);
      expect(plan.amenities.map((amenity) => amenity.kind).sort()).toEqual([...wanted].sort());
    }
  });

  it("keeps every amenity inside the site, its wall and the site's circle", () => {
    for (const project of SITES) {
      const plan = planSite(project);
      for (const amenity of plan.amenities) {
        expect(Math.abs(amenity.east) + amenity.width / 2).toBeLessThanOrEqual(
          plan.width / 2 - EDGE_MARGIN + 1e-6,
        );
        expect(Math.abs(amenity.south) + amenity.depth / 2).toBeLessThanOrEqual(
          plan.depth / 2 - EDGE_MARGIN + 1e-6,
        );
        for (const [east, south] of [
          [amenity.east - amenity.width / 2, amenity.south - amenity.depth / 2],
          [amenity.east + amenity.width / 2, amenity.south + amenity.depth / 2],
          [amenity.east - amenity.width / 2, amenity.south + amenity.depth / 2],
          [amenity.east + amenity.width / 2, amenity.south - amenity.depth / 2],
        ] as const) {
          expect(Math.hypot(east, south)).toBeLessThanOrEqual(plan.radius);
        }
      }
    }
  });

  it("never overlaps a building, a plot, a road, the parked cars, the entrance, the crane or another amenity", () => {
    for (const project of SITES) {
      const plan = planSite(project);
      const others = obstacles(plan);
      plan.amenities.forEach((amenity, index) => {
        for (const other of others) {
          expect(
            overlap(amenity, other.box),
            `${project.slug}: ${amenity.kind} on the ${other.what}`,
          ).toBe(false);
        }
        for (const second of plan.amenities.slice(index + 1)) {
          expect(
            overlap(amenity, second),
            `${project.slug}: ${amenity.kind} on ${second.kind}`,
          ).toBe(false);
        }
      });
    }
  });

  it("keeps the trees off the amenities", () => {
    for (const project of SITES) {
      const plan = planSite(project);
      for (const tree of plan.trees) {
        for (const amenity of plan.amenities) {
          expect(overlap({ east: tree.east, south: tree.south, width: 0, depth: 0 }, amenity)).toBe(
            false,
          );
        }
      }
    }
  });

  it("grows a full villa or plot site to the north to make room, keeping the gate at the front", () => {
    const villas = { ...sample("sample-palm-court"), totalUnits: 24 };
    const without = planSite({ ...villas, amenities: [] });
    const withAll = planSite({ ...villas, amenities: EVERY_KIND });
    expect(withAll.amenities).toHaveLength(5);
    expect(withAll.depth).toBeGreaterThan(without.depth);
    expect(withAll.width).toBe(without.width);
    expect(withAll.gate.south).toBe(withAll.depth / 2);
    // The villas keep their distance from the gate.
    const lastRow = (plan: SitePlan) => Math.max(...plan.villas.map((villa) => villa.south));
    expect(withAll.depth / 2 - lastRow(withAll)).toBeCloseTo(without.depth / 2 - lastRow(without));
    const plots = { ...sample("sample-green-acres"), amenities: EVERY_KIND };
    expect(planSite(plots).amenities).toHaveLength(5);
    expect(planSite(plots).depth).toBeGreaterThan(planSite({ ...plots, amenities: [] }).depth);
  });

  it("puts a listed pool of a tower site in its usual place beside the parking strip", () => {
    const plan = planSite(sample("sample-lake-view"));
    const pool = plan.amenities.find((amenity) => amenity.kind === "pool");
    expect(pool).toMatchObject({ east: -plan.width / 4, south: plan.depth / 2 - 12 });
  });

  it("draws nothing on empty land, whatever its list says", () => {
    expect(planSite({ ...sample("sample-open-land"), amenities: EVERY_KIND }).amenities).toEqual(
      [],
    );
  });

  it("places the same amenities in the same spots every time", () => {
    const project = { ...sample("sample-sea-breeze"), amenities: EVERY_KIND };
    expect(planSite(project).amenities).toEqual(planSite(project).amenities);
  });
});

describe("UT-explore-amenity-guest: a guest's made-up city has made-up amenities only (ADR-235, D1)", () => {
  it("gives each made-up project the amenities of the fictional sample it copies, never another list", () => {
    const sampleLists = new Set(
      SAMPLE_PROJECTS.map((project) => JSON.stringify(project.amenities)),
    );
    const projects = madeUpCity("chennai");
    for (const [index, project] of projects.entries()) {
      const copied = SAMPLE_PROJECTS[index % SAMPLE_PROJECTS.length];
      expect(project.amenities).toEqual(copied?.amenities);
      expect(sampleLists.has(JSON.stringify(project.amenities))).toBe(true);
    }
  });

  it("reads nothing but the samples: the made-up city is the same whatever real projects exist", () => {
    expect(madeUpCity("madurai")).toEqual(madeUpCity("madurai"));
    expect(madeUpCity("madurai").map((project) => project.amenities)).toEqual(
      madeUpCity("chennai").map((project) => project.amenities),
    );
  });
});

/** A kitbag without WebGL or canvases: shared shapes, plain materials and the fallback palette. */
function testBag(): Kitbag {
  const material = new MeshStandardMaterial();
  return {
    box: new BoxGeometry(1, 1, 1),
    cylinder: new CylinderGeometry(0.5, 0.5, 1, 12),
    palette: readPalette(null),
    material: (name: string, make: () => MeshStandardMaterial) => make(),
    plain: () => material,
    facade: () => material,
  } as unknown as Kitbag;
}

describe("UT-explore-amenity-kits: each amenity has its kit and its quality levels (plan step 7)", () => {
  it("has a kit for every kind, the clubhouse on every level and the ground amenities on detail levels", () => {
    for (const kind of AMENITY_KINDS) expect(AMENITY_KITS[kind].name).toBe(kind);
    expect(AMENITY_KITS.clubhouse.levels).toEqual(["strong", "normal", "weak"]);
    for (const kind of ["pool", "court", "track", "play"] as const) {
      expect(AMENITY_KITS[kind].levels).toEqual(["strong", "normal"]);
    }
  });

  it.each(AMENITY_KINDS)("draws %s as instanced parts that a tap on picks the project", (kind) => {
    const plan = planSite({ ...sample("sample-sea-breeze"), amenities: EVERY_KIND });
    const amenity = plan.amenities.find((one) => one.kind === (kind as AmenityKind));
    if (!amenity) throw new Error(kind);
    const batches = new Batches();
    const group = new Group();
    const context: KitContext = {
      bag: testBag(),
      batches,
      group,
      quality: "strong",
      shadows: false,
      pick: { projectId: plan.projectId, builderId: "builder" },
      east: 100,
      south: 50,
      plan,
      towerMeshes: [],
    };
    AMENITY_KITS[kind].draw(context, amenity);
    const meshes = batches.build(group, false);
    expect(meshes.length).toBeGreaterThan(0);
    expect(group.children).toHaveLength(meshes.length);
    for (const mesh of meshes) {
      expect(mesh.isInstancedMesh).toBe(true);
      const picks = mesh.userData.picks as ({ projectId: string } | null)[];
      expect(picks.every((pick) => pick?.projectId === plan.projectId)).toBe(true);
    }
  });

  it("draws only the clubhouse block on the weak level", () => {
    const plan = planSite({ ...sample("sample-sea-breeze"), amenities: EVERY_KIND });
    const club = plan.amenities.find((one) => one.kind === "clubhouse");
    if (!club) throw new Error("clubhouse");
    const batches = new Batches();
    const group = new Group();
    AMENITY_KITS.clubhouse.draw(
      {
        bag: testBag(),
        batches,
        group,
        quality: "weak",
        shadows: false,
        pick: { projectId: plan.projectId, builderId: "builder" },
        east: 0,
        south: 0,
        plan,
        towerMeshes: [],
      },
      club,
    );
    expect(batches.build(group, false).map((mesh) => mesh.name)).toEqual(["clubhouse-body"]);
  });
});

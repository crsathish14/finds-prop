// @vitest-environment jsdom
import { InstancedMesh, Matrix4, Mesh, Vector3, type Object3D } from "three";
import { describe, expect, it } from "vitest";
import { SAMPLE_ELEVATION } from "../elevation/sample";
import { floorMarks } from "../plan/floors";
import { planElevation } from "../plan/elevation";
import { planSite } from "../plan/shape";
import { planCity } from "../plan/world";
import { QUALITY, settingsFor, type QualityLevel } from "../quality";
import { SAMPLE_ELEVATION_PROJECT, SAMPLE_PROJECTS } from "../sample";
import { readPalette } from "../scene/colours";
import { closeFloors, openFloors } from "../scene/floors";
import { bodyPrisms, prismGeometry } from "../scene/kits/elevation/body";
import { boardValues, maskValues } from "../scene/kits/elevation/textures";
import { makeKitbag } from "../scene/materials";
import { drawWorld } from "../scene/world";

const CITY = planCity([SAMPLE_ELEVATION_PROJECT], "chennai");
const SITE = CITY.sites[0];

/** The sample drawn at a level (and in the evening if asked), with its kitbag. */
function drawn(level: QualityLevel, evening = false) {
  const quality = settingsFor(level, false);
  const bag = makeKitbag(readPalette(null), { evening: evening && quality.evening });
  return { world: drawWorld(CITY, bag, quality), bag };
}

/** Every instanced part of a drawn world, by name. */
function parts(root: Object3D): Map<string, InstancedMesh> {
  const found = new Map<string, InstancedMesh>();
  root.traverse((object) => {
    if (object instanceof InstancedMesh) found.set(object.name, object);
  });
  return found;
}

/**
 * How many copies of an instanced part are not hidden (a hidden copy is scaled to nothing); with `tower`, only the
 * copies that count as the tower.
 */
function shown(mesh: InstancedMesh | undefined, tower = false): number {
  if (!mesh) return 0;
  const picks = (mesh.userData.picks ?? []) as ({ part?: string } | null)[];
  const matrix = new Matrix4();
  let count = 0;
  for (let index = 0; index < mesh.count; index += 1) {
    if (tower && picks[index]?.part !== "tower") continue;
    mesh.getMatrixAt(index, matrix);
    if (matrix.determinant() !== 0) count += 1;
  }
  return count;
}

describe("building descriptions in the 3D view", () => {
  it("puts the described building on the project's tower, at its outline's size", () => {
    const tower = SITE?.plan.towers[0];
    expect(SITE?.plan.towers).toHaveLength(1);
    expect(tower?.elevation?.floors).toBe(3);
    expect(tower?.width).toBe(14);
    expect(tower?.depth).toBe(18);
  });

  it("keeps the guessed towers for projects without a description, and uses one only for towers", () => {
    for (const project of SAMPLE_PROJECTS)
      for (const tower of planSite(project).towers) expect(tower.elevation).toBeUndefined();
    const villa = planSite({ ...SAMPLE_ELEVATION_PROJECT, propertyType: "villa" });
    expect(villa.towers).toHaveLength(0);
    const office = planSite({ ...SAMPLE_ELEVATION_PROJECT, propertyType: "office" });
    expect(office.towers[0]?.elevation).toBeDefined();
    // Every tower of a project uses the one description; their lit windows differ.
    const two = planSite({ ...SAMPLE_ELEVATION_PROJECT, towerCount: 2 });
    expect(two.towers).toHaveLength(2);
    expect(two.towers[0]?.elevation?.glass.map((pane) => pane.lit)).not.toEqual(
      two.towers[1]?.elevation?.glass.map((pane) => pane.lit),
    );
  });

  it("draws the full detail on the strong and normal levels", () => {
    for (const level of ["strong", "normal"] as const) {
      const found = parts(drawn(level).world.root);
      for (const name of [
        "elevation-solid",
        "elevation-rail",
        "elevation-skin-boards-horizontal",
        "elevation-skin-screen-tree",
        "elevation-skin-slats",
        "elevation-plant",
        "elevation-light",
        "car-body",
      ])
        expect(found.has(name), `${level}: ${name}`).toBe(true);
      expect([...found.keys()].some((name) => name.startsWith("elevation-glass-"))).toBe(true);
      // Not the guessed tower's parts.
      for (const name of ["tower-lobby", "balcony-slab", "facade-shade", "roof-lift"])
        expect(found.has(name)).toBe(false);
    }
  });

  it("draws only the raised outline, its roof band and stilts on the weak level", () => {
    const { world } = drawn("weak");
    const found = parts(world.root);
    expect([...found.keys()].filter((name) => name.startsWith("elevation-"))).toEqual([
      "elevation-solid",
    ]);
    expect(found.has("car-body")).toBe(false);
    const plan = SITE?.plan.towers[0]?.elevation;
    expect(found.get("elevation-solid")?.count).toBe(plan?.columns.length);
    // The body and one roof band (the overhang is all one colour), both hidden while the floors are open.
    expect(world.towers.get(SAMPLE_ELEVATION_PROJECT.id)).toHaveLength(2);
  });

  it("lights in the evening exactly the windows the bays put there and the plan marks lit", () => {
    const plan = SITE?.plan.towers[0]?.elevation;
    const lit = plan?.glass.filter((pane) => pane.lit).length ?? 0;
    expect(lit).toBeGreaterThan(0);
    const evening = parts(drawn("strong", true).world.root);
    const litParts = [...evening.entries()].filter(([name]) =>
      name.startsWith("elevation-glass-lit-"),
    );
    expect(litParts.reduce((sum, [, mesh]) => sum + mesh.count, 0)).toBe(lit);
    expect(evening.has("elevation-light-lit")).toBe(true);
    const day = parts(drawn("strong").world.root);
    expect([...day.keys()].some((name) => name.startsWith("elevation-glass-lit-"))).toBe(false);
    // Normal devices never draw the evening.
    const normal = parts(drawn("normal", true).world.root);
    expect([...normal.keys()].some((name) => name.startsWith("elevation-glass-lit-"))).toBe(false);
  });

  it("hides the whole building while its floors are open, and brings it back", () => {
    const { world, bag } = drawn("strong");
    if (!SITE) throw new Error("the sample has a site");
    const found = parts(world.root);
    const before = shown(found.get("elevation-solid"), true);
    expect(before).toBeGreaterThan(100);
    const open = openFloors(world, SITE, floorMarks([], 3), bag);
    expect(open?.slabs.size).toBe(4);
    expect(shown(found.get("elevation-solid"), true)).toBe(0);
    expect(shown(found.get("elevation-skin-screen-tree"))).toBe(0);
    // The compound's pillars belong to the site, not the tower: they stay.
    expect(shown(found.get("elevation-solid"))).toBeGreaterThan(0);
    for (const mesh of world.towers.get(SAMPLE_ELEVATION_PROJECT.id) ?? [])
      expect(mesh.visible).toBe(false);
    if (open) closeFloors(open);
    expect(shown(found.get("elevation-solid"), true)).toBe(before);
  });

  it("winds every face of the body to face out of its piece", () => {
    const plain = planElevation(SAMPLE_ELEVATION, 3);
    const winged = planElevation(
      { ...SAMPLE_ELEVATION, wings: [{ across: [0, 4], back: [0, 18], floorsLower: 1 }] },
      3,
    );
    for (const plan of [plain, winged]) checkWinding(plan, plan === plain);
    // The stilts: the body has an underside facing down at the top of the ground floor.
    expect(
      bodyPrisms(winged).every((prism) => prism.capBottom && prism.bottom === winged.base),
    ).toBe(true);
  });

  function checkWinding(plan: ReturnType<typeof planElevation>, oneBlock: boolean): void {
    const geometry = prismGeometry(bodyPrisms(plan));
    const position = geometry.getAttribute("position");
    const normal = geometry.getAttribute("normal");
    const first = new Vector3();
    const second = new Vector3();
    const third = new Vector3();
    const facing = new Vector3();
    for (let index = 0; index < position.count; index += 3) {
      first.fromBufferAttribute(position, index);
      second.fromBufferAttribute(position, index + 1);
      third.fromBufferAttribute(position, index + 2);
      facing.crossVectors(second.clone().sub(first), third.clone().sub(first)).normalize();
      const stored = new Vector3().fromBufferAttribute(normal, index);
      // Anticlockwise seen from outside: the winding's normal is the stored one.
      expect(facing.dot(stored)).toBeGreaterThan(0.99);
      // Walls of a single convex block face away from the building's middle.
      if (oneBlock && Math.abs(stored.y) < 0.5) {
        const middle = first.clone().add(second).add(third).divideScalar(3);
        expect(stored.x * middle.x + stored.z * middle.z).toBeGreaterThan(0);
      }
    }
  }

  it("draws the panels' pictures from numbers: boards with joints, screens with holes", () => {
    const boards = boardValues("horizontal");
    const light = [...boards].filter((_, index) => index % 4 === 0);
    expect(Math.min(...light)).toBeLessThan(120);
    expect(Math.max(...light)).toBeGreaterThan(200);
    for (const kind of [
      "screen-tree",
      "screen-leaves",
      "screen-lines",
      "screen-dots",
      "bars",
      "slats",
    ] as const) {
      const mask = [...maskValues(kind)].filter((_, index) => index % 4 === 1);
      const solid = mask.filter((value) => value === 255).length / mask.length;
      expect(new Set(mask), kind).toEqual(new Set([0, 255]));
      expect(solid, kind).toBeGreaterThan(0.1);
      expect(solid, kind).toBeLessThan(0.9);
    }
  });

  it("gives every mesh of the building the project's pick, as the tower", () => {
    const { world } = drawn("strong");
    for (const mesh of world.towers.get(SAMPLE_ELEVATION_PROJECT.id) ?? []) {
      expect(mesh).toBeInstanceOf(Mesh);
      expect(mesh.userData.pick).toEqual({
        projectId: SAMPLE_ELEVATION_PROJECT.id,
        builderId: SAMPLE_ELEVATION_PROJECT.builderId,
        part: "tower",
      });
    }
    expect(QUALITY.weak.detail).toBe(false);
  });
});

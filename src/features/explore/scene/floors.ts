import {
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Vector3,
  type Color,
} from "three";
import {
  floorBase,
  floorTower,
  slabHeight,
  stackHeight,
  type FloorMark,
  type FloorState,
} from "../plan/floors";
import type { PlacedSite } from "../plan/world";
import type { Kitbag } from "./materials";
import type { DrawnWorld } from "./world";

/**
 * The opened floors of one project (ADR-235): the project's tower parts are hidden and its tallest tower is drawn
 * again as separate floor slabs, a gap between each. Floors with free flats glow; a tap on a slab picks that floor.
 */

export type OpenFloors = {
  group: Group;
  projectId: string;
  /** Slab meshes by floor number. */
  slabs: Map<number, Mesh>;
  /** Where the stack stands and how tall it is (for the camera and the tags). */
  east: number;
  south: number;
  width: number;
  depth: number;
  height: number;
  /** Undoes the hiding of the project's tower parts. */
  restore: () => void;
};

const ZERO = new Matrix4().makeScale(0, 0, 0);

function slabMaterial(bag: Kitbag, state: FloorState | "picked"): MeshStandardMaterial {
  const { palette } = bag;
  const colour: Record<FloorState | "picked", Color> = {
    free: palette.free,
    hold: palette.hold,
    sold: palette.sold,
    none: palette.slab,
    picked: palette.pick,
  };
  const glow = state === "free" ? 0.45 : state === "picked" ? 0.6 : 0;
  return bag.material(
    `floor-${state}`,
    () =>
      new MeshStandardMaterial({
        color: colour[state],
        emissive: colour[state],
        emissiveIntensity: glow,
        roughness: 0.6,
        transparent: state === "none",
        opacity: state === "none" ? 0.55 : 1,
      }),
  );
}

/** Hides every tower part of a project (its bodies and its instanced lobby, balconies and roof parts). */
function hideTowerParts(world: DrawnWorld, site: PlacedSite): () => void {
  const undo: (() => void)[] = [];
  for (const mesh of world.towers.get(site.project.id) ?? []) {
    mesh.visible = false;
    undo.push(() => {
      mesh.visible = true;
    });
  }
  const group = world.builders.get(site.project.builderId);
  group?.traverse((object) => {
    if (!(object instanceof InstancedMesh)) return;
    const picks = object.userData.picks as
      ({ projectId: string; part?: string } | null)[] | undefined;
    if (!picks) return;
    const saved: { index: number; matrix: Matrix4 }[] = [];
    picks.forEach((pick, index) => {
      if (pick?.projectId !== site.project.id || pick.part !== "tower") return;
      const matrix = new Matrix4();
      object.getMatrixAt(index, matrix);
      saved.push({ index, matrix });
      object.setMatrixAt(index, ZERO);
    });
    if (saved.length === 0) return;
    object.instanceMatrix.needsUpdate = true;
    undo.push(() => {
      for (const { index, matrix } of saved) object.setMatrixAt(index, matrix);
      object.instanceMatrix.needsUpdate = true;
    });
  });
  return () => {
    for (const step of undo) step();
  };
}

/** Opens a project's floors. Null when the project has no tower to open. */
export function openFloors(
  world: DrawnWorld,
  site: PlacedSite,
  marks: readonly FloorMark[],
  bag: Kitbag,
): OpenFloors | null {
  const tower = floorTower(site.plan);
  if (!tower || marks.length === 0) return null;
  const restore = hideTowerParts(world, site);
  const group = new Group();
  group.name = `floors-${site.project.id}`;
  const east = site.east + tower.east;
  const south = site.south + tower.south;
  const slabs = new Map<number, Mesh>();
  for (const mark of marks) {
    const slab = new Mesh(bag.box, slabMaterial(bag, mark.state));
    slab.position.set(east, floorBase(mark.floor), south);
    slab.scale.set(tower.width, slabHeight(mark.floor), tower.depth);
    slab.userData.pick = {
      projectId: site.project.id,
      builderId: site.project.builderId,
      part: "floor",
      floor: mark.floor,
    };
    slab.userData.state = mark.state;
    group.add(slab);
    slabs.set(mark.floor, slab);
  }
  return {
    group,
    projectId: site.project.id,
    slabs,
    east,
    south,
    width: tower.width,
    depth: tower.depth,
    height: stackHeight(marks),
    restore,
  };
}

/** Marks one floor as picked (null: none), putting the others back in their own colours. */
export function pickFloor(open: OpenFloors, floor: number | null, bag: Kitbag): void {
  for (const [number, slab] of open.slabs) {
    const state = slab.userData.state as FloorState;
    slab.material = slabMaterial(bag, number === floor ? "picked" : state);
  }
}

/** The middle of a floor's front edge, for its tag. */
export function floorPoint(open: OpenFloors, floor: number): Vector3 | null {
  const slab = open.slabs.get(floor);
  if (!slab) return null;
  return new Vector3(
    open.east + open.width / 2,
    slab.position.y + slab.scale.y,
    open.south + open.depth / 2,
  );
}

/** Puts the project's towers back. The slabs share the kitbag's box and materials, so nothing is freed here. */
export function closeFloors(open: OpenFloors): void {
  open.group.removeFromParent();
  open.restore();
}

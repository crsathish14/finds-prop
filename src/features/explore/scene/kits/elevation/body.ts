import { BufferGeometry, Color, Float32BufferAttribute, Mesh, Vector3 } from "three";
import type { ElevationColour } from "../../../elevation/parts";
import { floorBottom, floorHeight, type ElevationPlan, type Local } from "../../../plan/elevation";
import type { TowerPlan } from "../../../plan/shape";
import { placeMatrix } from "../../batches";
import type { Kitbag } from "../../materials";
import { ALL_LEVELS, type Kit, type KitContext } from "../kit";

/**
 * The body of a described building (ADR-237), drawn at every quality level: its outline raised to its height in its
 * own colours (each piece of the outline to its own floors, so a wing stops lower), the band round its roof (a
 * parapet or an overhang) and, on stilts, the ground floor's columns. From far away this is the whole building; the
 * parts on its walls (parts.ts) are added on the strong and normal levels.
 */

/** A tower with its described building. */
export type DescribedTower = TowerPlan & { elevation: ElevationPlan };

/** A straight-sided solid: a convex outline (in the tower's frame) from `bottom` to `top` metres up. */
export type Prism = { points: Local[]; bottom: number; top: number; capBottom: boolean };

const WHITE = new Color(1, 1, 1);

/**
 * One geometry for many convex prisms, with flat normals: every face is wound to face out of its own prism (its top
 * up, its bottom down, each wall away from the prism's middle), so three.js draws its outside. Faces between two
 * prisms that touch lie inside the building and are never seen.
 */
export function prismGeometry(prisms: readonly Prism[]): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const edgeOne = new Vector3();
  const edgeTwo = new Vector3();
  const facing = new Vector3();
  const triangle = (first: Vector3, second: Vector3, third: Vector3, want: Vector3) => {
    edgeOne.subVectors(second, first);
    edgeTwo.subVectors(third, first);
    facing.crossVectors(edgeOne, edgeTwo);
    if (facing.lengthSq() < 1e-12) return;
    const ordered = facing.dot(want) >= 0 ? [first, second, third] : [first, third, second];
    facing.normalize();
    if (facing.dot(want) < 0) facing.negate();
    for (const corner of ordered) {
      positions.push(corner.x, corner.y, corner.z);
      normals.push(facing.x, facing.y, facing.z);
    }
  };
  const up = new Vector3(0, 1, 0);
  const down = new Vector3(0, -1, 0);
  for (const prism of prisms) {
    const { points, bottom, top } = prism;
    if (points.length < 3 || top <= bottom) continue;
    const middle = points.reduce(
      (sum, point) => ({
        east: sum.east + point.east / points.length,
        south: sum.south + point.south / points.length,
      }),
      { east: 0, south: 0 },
    );
    const at = (point: Local, height: number) => new Vector3(point.east, height, point.south);
    const first = points[0] ?? middle;
    for (let index = 1; index < points.length - 1; index += 1) {
      const second = points[index] ?? first;
      const third = points[index + 1] ?? first;
      triangle(at(first, top), at(second, top), at(third, top), up);
      if (prism.capBottom) triangle(at(first, bottom), at(second, bottom), at(third, bottom), down);
    }
    points.forEach((point, index) => {
      const next = points[(index + 1) % points.length] ?? point;
      const alongEast = next.east - point.east;
      const alongSouth = next.south - point.south;
      const out = new Vector3(alongSouth, 0, -alongEast);
      const towardsMiddle = new Vector3(middle.east - point.east, 0, middle.south - point.south);
      if (out.dot(towardsMiddle) > 0) out.negate();
      triangle(at(point, bottom), at(next, bottom), at(next, top), out);
      triangle(at(point, bottom), at(next, top), at(point, top), out);
    });
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

/** The prisms of the body: each block of the outline from the base up to its own roof. */
export function bodyPrisms(plan: ElevationPlan): Prism[] {
  return plan.blocks
    .filter((block) => block.floors > 0 || !plan.stilt)
    .map((block) => ({
      points: block.points,
      bottom: plan.base,
      top: floorBottom(block.floors) + floorHeight(block.floors),
      capBottom: plan.stilt,
    }));
}

/** The colour of a name from the description's palette. */
export function namedColour(bag: Kitbag, name: ElevationColour): Color {
  return bag.palette.elevation[name];
}

/** Adds one of the building's own meshes: it counts as the tower for taps and hides while the floors are open. */
function addMesh(context: KitContext, geometry: BufferGeometry, colour: Color, at: Local): void {
  const mesh = new Mesh(geometry, context.bag.plain(colour));
  mesh.position.set(at.east, 0, at.south);
  mesh.castShadow = context.shadows;
  mesh.receiveShadow = context.shadows;
  mesh.userData.pick = { ...context.pick, part: "tower" };
  context.group.add(mesh);
  context.towerMeshes.push(mesh);
}

export const elevationBodyKit: Kit<DescribedTower> = {
  name: "elevation-body",
  levels: ALL_LEVELS,
  draw: (context, tower) => {
    const plan = tower.elevation;
    const at = { east: context.east + tower.east, south: context.south + tower.south };
    addMesh(
      context,
      prismGeometry(bodyPrisms(plan)),
      namedColour(context.bag, plan.colours.body),
      at,
    );
    const bands = new Map<ElevationColour, Prism[]>();
    for (const strip of plan.strips) {
      const list = bands.get(strip.colour) ?? [];
      list.push({ points: strip.corners, bottom: strip.from, top: strip.to, capBottom: true });
      bands.set(strip.colour, list);
    }
    for (const [colour, prisms] of bands)
      addMesh(context, prismGeometry(prisms), namedColour(context.bag, colour), at);
    const material = context.bag.plain(WHITE);
    for (const column of plan.columns) {
      context.batches.add(
        "elevation-solid",
        context.bag.box,
        material,
        placeMatrix(
          at.east + column.east,
          column.up,
          at.south + column.south,
          column.turn,
          column.width,
          column.height,
          column.depth,
        ),
        {
          colour: namedColour(context.bag, column.colour),
          pick: { ...context.pick, part: "tower" },
        },
      );
    }
  },
};

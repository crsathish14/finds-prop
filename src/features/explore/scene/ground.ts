import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  Vector2,
  type Material,
} from "three";
import type { ScenePoint } from "../plan/place";
import type { CityPlan } from "../plan/world";
import type { QualitySettings } from "../quality";
import type { Batches } from "./batches";
import { treeKit } from "./kits/tree";
import type { KitContext } from "./kits/kit";
import type { Kitbag } from "./materials";

/**
 * The stylised ground (plan section 2.4): a plain land colour, the sea beyond the coastline, the river and the main
 * roads as flat ribbons drawn from the hand-typed points, and trees on the open ground. No map data.
 */

/** A flat ribbon along a line, `width` metres wide, `lift` metres above the ground. */
export function ribbon(points: readonly ScenePoint[], width: number, lift: number): BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const half = width / 2;
  points.forEach((point, index) => {
    const before = points[Math.max(0, index - 1)] ?? point;
    const after = points[Math.min(points.length - 1, index + 1)] ?? point;
    let dx = after.east - before.east;
    let dz = after.south - before.south;
    const length = Math.hypot(dx, dz) || 1;
    dx /= length;
    dz /= length;
    positions.push(
      point.east - dz * half,
      lift,
      point.south + dx * half,
      point.east + dz * half,
      lift,
      point.south - dx * half,
    );
    if (index > 0) {
      const base = (index - 1) * 2;
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // Ribbons are seen from above; make every normal point up whatever the winding.
  const normals = geometry.getAttribute("normal");
  for (let index = 0; index < normals.count; index += 1) normals.setXYZ(index, 0, 1, 0);
  return geometry;
}

function flat(geometry: BufferGeometry, material: Material, receive: boolean): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = receive;
  return mesh;
}

/** Draws the ground of a city plan into a new group. Trees go into the batches. */
export function drawGround(
  plan: CityPlan,
  bag: Kitbag,
  batches: Batches,
  quality: QualitySettings,
  treeContext: KitContext,
): Group {
  const group = new Group();
  group.name = "ground";
  const palette = bag.palette;
  const size = plan.groundRadius * 2;
  const land = new PlaneGeometry(size * 2, size * 2);
  land.rotateX(-Math.PI / 2);
  const landMesh = flat(land, bag.plain(palette.land, { roughness: 1 }), quality.shadows);
  landMesh.userData.ground = true;
  group.add(landMesh);

  if (plan.sea) {
    // The shape is drawn in x and y with y = -z, then laid flat facing up.
    const shape = new Shape(plan.sea.map((point) => new Vector2(point.east, -point.south)));
    const sea = new ShapeGeometry(shape);
    sea.rotateX(-Math.PI / 2);
    sea.translate(0, 0.08, 0);
    const seaMesh = flat(sea, bag.plain(palette.sea, { roughness: 0.25, metalness: 0.1 }), false);
    seaMesh.userData.ground = true;
    group.add(seaMesh);
  }
  for (const line of plan.lines) {
    if (line.kind === "coast") {
      group.add(
        flat(ribbon(line.points, 28, 0.1), bag.plain(palette.sand, { roughness: 1 }), false),
      );
    } else if (line.kind === "river") {
      group.add(
        flat(ribbon(line.points, 22, 0.12), bag.plain(palette.water, { roughness: 0.3 }), false),
      );
    } else {
      group.add(flat(ribbon(line.points, 16, 0.14), bag.plain(palette.kerb), quality.shadows));
      group.add(
        flat(
          ribbon(line.points, 13, 0.18),
          bag.plain(palette.road, { roughness: 0.9 }),
          quality.shadows,
        ),
      );
    }
  }
  for (const child of group.children) child.userData.ground = true;

  const share = quality.groundTrees;
  plan.trees.forEach((tree, index) => {
    if ((index % 100) / 100 >= share) return;
    treeKit.draw(treeContext, {
      ...tree,
      east: 0,
      south: 0,
      worldEast: tree.east,
      worldSouth: tree.south,
    });
  });
  return group;
}

import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  Vector2,
  type Color,
  type Material,
} from "three";
import { streetLamps } from "../plan/lamps";
import type { ScenePoint } from "../plan/place";
import { LINE_WIDTH, type CityPlan } from "../plan/world";
import { drawsAt, type QualitySettings } from "../quality";
import type { Batches } from "./batches";
import { lampKit } from "./kits/lamp";
import { treeKit } from "./kits/tree";
import type { KitContext } from "./kits/kit";
import type { Kitbag } from "./materials";

/**
 * The stylised ground (plan section 2.4): a plain land colour, the sea beyond the coastline, the river and the main
 * roads as flat ribbons drawn from the hand-typed points, trees on the open ground, and in the evening street lights
 * along the roads. No map data. With the real-looking finish (strong devices only) the land has a fine grain and the
 * sea and the river reflect the sky.
 */

/** With the finish, the land's grain repeats every this many metres. */
export const LAND_GRAIN_METRES = 60;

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
      // Wound to face up (counter-clockwise seen from above): only front faces are drawn, so a ribbon wound the
      // other way was never seen from the camera above it.
      const base = (index - 1) * 2;
      indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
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

/** A closed outline laid flat on the ground (y = 0), facing up. */
function outlineGeometry(outline: readonly ScenePoint[]): BufferGeometry {
  // The shape is drawn in x and y with y = -z, then laid flat facing up.
  const geometry = new ShapeGeometry(
    new Shape(outline.map((point) => new Vector2(point.east, -point.south))),
  );
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

/**
 * The flat layers drawn over the land and the sea, in the order they are painted (later on top). They all lie at
 * y = 0: a few centimetres between flat layers cannot be told apart by the depth buffer at city distance (the camera
 * sees from 1 m to several kilometres), which drew streaks. So each layer is painted after the ground in a fixed
 * order (`renderOrder`), pulled towards the camera by a polygon offset so the ground never shows through it, and
 * writes no depth, so the layer above it wins by order alone. Buildings and trees are painted earlier (order 0) and
 * still hide the layers behind them.
 */
const LAYER_ORDER = { sand: 1, river: 2, kerb: 3, road: 4 } as const;
type LayerName = keyof typeof LAYER_ORDER;

function layerMaterial(
  bag: Kitbag,
  name: LayerName,
  colour: Color,
  roughness: number,
): MeshStandardMaterial {
  return bag.material(
    `ground-layer-${name}`,
    () =>
      new MeshStandardMaterial({
        color: colour,
        roughness,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        envMap: bag.realistic && name === "river" ? bag.environment() : null,
      }),
  );
}

/** The land's own material: plain, or with the finish a fine grain laid in metres (one repeat per LAND_GRAIN_METRES). */
function landMaterial(bag: Kitbag): MeshStandardMaterial {
  if (!bag.realistic) return bag.plain(bag.palette.land, { roughness: 1 });
  return bag.material(
    "ground-land-grain",
    () =>
      new MeshStandardMaterial({
        color: bag.palette.land,
        roughness: 1,
        map: bag.grain(1 / LAND_GRAIN_METRES),
      }),
  );
}

/** Sets a flat geometry's picture coordinates to its place in metres (x east, y north), as the land's outline has. */
export function metreUVs(geometry: BufferGeometry): BufferGeometry {
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  if (!uv) return geometry;
  for (let index = 0; index < uv.count; index += 1)
    uv.setXY(index, position.getX(index), -position.getZ(index));
  uv.needsUpdate = true;
  return geometry;
}

function layer(
  points: readonly ScenePoint[],
  width: number,
  material: MeshStandardMaterial,
  name: LayerName,
  receive: boolean,
): Mesh {
  const mesh = flat(ribbon(points, width, 0), material, receive);
  mesh.renderOrder = LAYER_ORDER[name];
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
  // Land and sea meet at the coast and never overlap: the land is cut where the sea is.
  let land: BufferGeometry;
  if (plan.land) {
    land = outlineGeometry(plan.land);
  } else {
    const size = plan.groundRadius * 2;
    land = new PlaneGeometry(size * 2, size * 2);
    land.rotateX(-Math.PI / 2);
  }
  if (bag.realistic) metreUVs(land);
  group.add(flat(land, landMaterial(bag), quality.shadows));
  if (plan.sea) {
    group.add(
      flat(
        outlineGeometry(plan.sea),
        bag.plain(palette.sea, { roughness: 0.25, metalness: 0.1 }),
        false,
      ),
    );
  }

  const sand = layerMaterial(bag, "sand", palette.sand, 1);
  const water = layerMaterial(bag, "river", palette.water, 0.3);
  const kerb = layerMaterial(bag, "kerb", palette.kerb, 0.85);
  const road = layerMaterial(bag, "road", palette.road, 0.9);
  for (const line of plan.lines) {
    if (line.kind === "coast") {
      group.add(layer(line.points, LINE_WIDTH.coast, sand, "sand", false));
    } else if (line.kind === "river") {
      group.add(layer(line.points, LINE_WIDTH.river, water, "river", false));
    } else {
      group.add(layer(line.points, LINE_WIDTH.road, kerb, "kerb", quality.shadows));
      group.add(layer(line.points, 13, road, "road", quality.shadows));
    }
  }
  for (const child of group.children) child.userData.ground = true;

  // In the evening (strong devices only), street lights along the main roads.
  if (bag.evening && drawsAt(lampKit.levels, quality.level)) {
    for (const lamp of streetLamps(plan)) lampKit.draw(treeContext, lamp);
  }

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

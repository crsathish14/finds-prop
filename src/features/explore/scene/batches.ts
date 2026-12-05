import {
  Color,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from "three";

/**
 * Instancing for repeated parts (ADR-234, a day-one foundation): every kit adds its trees, cars, balconies, tanks and
 * so on here by part name, and `build` turns each part into one InstancedMesh, so a whole city is a few hundred draw
 * calls. A part may carry a colour per copy (a car's paint) and what a tap on that copy picks.
 */

/** What a tap picks: a project's site (and which part of it, such as "tower"), or one floor of opened floors. */
export type PickInfo = { projectId: string; builderId: string; part?: string; floor?: number };

type Part = {
  geometry: BufferGeometry;
  material: Material;
  matrices: Matrix4[];
  colours: (Color | null)[];
  picks: (PickInfo | null)[];
  castShadow: boolean;
  receiveShadow: boolean;
  renderOrder: number;
};

const position = new Vector3();
const rotation = new Quaternion();
const size = new Vector3();
const upAxis = new Vector3(0, 1, 0);

/** A transform from a place, a turn around the up axis and a size. */
export function placeMatrix(
  east: number,
  up: number,
  south: number,
  turn = 0,
  scaleX = 1,
  scaleY = 1,
  scaleZ = 1,
): Matrix4 {
  position.set(east, up, south);
  rotation.setFromAxisAngle(upAxis, turn);
  size.set(scaleX, scaleY, scaleZ);
  return new Matrix4().compose(position, rotation, size);
}

export class Batches {
  private readonly parts = new Map<string, Part>();

  /** Adds one copy of a part. The first copy of a name sets its geometry, material and shadows. */
  add(
    name: string,
    geometry: BufferGeometry,
    material: Material,
    matrix: Matrix4,
    options: {
      colour?: Color;
      pick?: PickInfo;
      castShadow?: boolean;
      receiveShadow?: boolean;
      /** When the part is painted (flat layers on the ground are painted after it, in order). */
      renderOrder?: number;
    } = {},
  ): void {
    let part = this.parts.get(name);
    if (!part) {
      part = {
        geometry,
        material,
        matrices: [],
        colours: [],
        picks: [],
        castShadow: options.castShadow ?? true,
        receiveShadow: options.receiveShadow ?? true,
        renderOrder: options.renderOrder ?? 0,
      };
      this.parts.set(name, part);
    }
    part.matrices.push(matrix);
    part.colours.push(options.colour ?? null);
    part.picks.push(options.pick ?? null);
  }

  /** How many copies of a part were added. */
  count(name: string): number {
    return this.parts.get(name)?.matrices.length ?? 0;
  }

  /** One InstancedMesh per part, added to `parent`. Pick information is kept on the mesh for taps. */
  build(parent: Object3D, shadows: boolean): InstancedMesh[] {
    const meshes: InstancedMesh[] = [];
    for (const [name, part] of this.parts) {
      const mesh = new InstancedMesh(part.geometry, part.material, part.matrices.length);
      mesh.name = name;
      part.matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      if (part.colours.some((colour) => colour !== null)) {
        const white = new Color(1, 1, 1);
        part.colours.forEach((colour, index) => mesh.setColorAt(index, colour ?? white));
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = shadows && part.castShadow;
      mesh.receiveShadow = shadows && part.receiveShadow;
      mesh.renderOrder = part.renderOrder;
      mesh.userData.picks = part.picks;
      mesh.computeBoundingSphere();
      parent.add(mesh);
      meshes.push(mesh);
    }
    this.parts.clear();
    return meshes;
  }
}

/** What a tap on a mesh (or one copy of an instanced mesh) picks, if anything. */
export function pickOf(object: Object3D, instanceId: number | undefined): PickInfo | null {
  const picks = object.userData.picks as (PickInfo | null)[] | undefined;
  if (picks && instanceId !== undefined) return picks[instanceId] ?? null;
  return (object.userData.pick as PickInfo | undefined) ?? null;
}

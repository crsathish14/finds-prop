import {
  BoxGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type BufferGeometry,
  type Color,
  type Texture,
} from "three";
import type { ScenePalette } from "./colours";

/**
 * Shared shapes, materials and facade pictures for the drawing kits (ADR-234). One copy of each, made the first time
 * a kit asks, so a city of many buildings shares a handful of materials. Facades are small pictures drawn on a canvas
 * (wall, framed glass windows, floor band, balcony line) and repeated across a tower's faces.
 */

/** Width of one facade bay (a window and its wall), in metres; the facade picture is one bay by one floor. */
export const BAY_WIDTH = 3.6;

export type Kitbag = {
  palette: ScenePalette;
  box: BufferGeometry;
  cylinder: BufferGeometry;
  roundCrown: BufferGeometry;
  coneCrown: BufferGeometry;
  hipRoof: BufferGeometry;
  material: (name: string, make: () => MeshStandardMaterial) => MeshStandardMaterial;
  plain: (
    colour: Color,
    options?: { roughness?: number; metalness?: number; opacity?: number },
  ) => MeshStandardMaterial;
  facade: (kind: FacadeKind, wall: number, glass: number) => MeshStandardMaterial;
  dispose: () => void;
};

export type FacadeKind = "flats" | "glass" | "villa" | "lobby";

/** Draws one bay of a facade on a canvas. */
function drawFacade(
  kind: FacadeKind,
  wall: string,
  glass: string,
  frame: string,
  band: string,
  door: string,
): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  const size = 128;
  canvas.width = size;
  canvas.height = size;
  const paint = canvas.getContext("2d");
  if (!paint) return null;
  const sky = (
    top: string,
    bottom: string,
    east: number,
    up: number,
    width: number,
    height: number,
  ) => {
    const gradient = paint.createLinearGradient(0, up, 0, up + height);
    gradient.addColorStop(0, top);
    gradient.addColorStop(1, bottom);
    paint.fillStyle = gradient;
    paint.fillRect(east, up, width, height);
  };
  if (kind === "glass") {
    sky(glass, frame, 0, 0, size, size);
    paint.fillStyle = frame;
    paint.fillRect(0, 0, 4, size);
    paint.fillRect(size / 2 - 1, 0, 2, size);
    paint.fillRect(0, size - 10, size, 10);
    paint.globalAlpha = 0.18;
    paint.fillStyle = wall;
    paint.fillRect(8, 6, 40, size - 24);
    paint.globalAlpha = 1;
    return canvas;
  }
  paint.fillStyle = wall;
  paint.fillRect(0, 0, size, size);
  if (kind === "lobby") {
    sky(glass, frame, 10, 14, size - 20, size - 14);
    paint.fillStyle = frame;
    paint.fillRect(size / 2 - 2, 14, 4, size - 14);
    return canvas;
  }
  if (kind === "villa") {
    // Upper floor: a window; lower floor: a window and a door.
    paint.fillStyle = frame;
    paint.fillRect(18, 10, 44, 40);
    sky(glass, frame, 21, 13, 38, 34);
    paint.fillRect(76, 10, 34, 40);
    paint.fillStyle = frame;
    paint.fillRect(18, 72, 44, 40);
    sky(glass, frame, 21, 75, 38, 34);
    paint.fillStyle = door;
    paint.fillRect(80, 66, 28, 62);
    paint.fillStyle = band;
    paint.fillRect(0, 58, size, 6);
    sky(glass, frame, 79, 13, 28, 34);
    return canvas;
  }
  // Flats: a framed window with a sill, the floor band, and the line of the balcony slab.
  paint.fillStyle = band;
  paint.fillRect(0, size - 14, size, 14);
  paint.fillStyle = frame;
  paint.fillRect(16, 18, size - 32, 82);
  sky(glass, frame, 20, 22, size - 40, 74);
  paint.fillStyle = frame;
  paint.fillRect(size / 2 - 2, 22, 4, 74);
  paint.fillRect(20, 56, size - 40, 3);
  paint.fillStyle = band;
  paint.fillRect(12, 100, size - 24, 5);
  return canvas;
}

export function makeKitbag(palette: ScenePalette): Kitbag {
  const materials = new Map<string, MeshStandardMaterial>();
  const textures: Texture[] = [];
  const box = new BoxGeometry(1, 1, 1);
  box.translate(0, 0.5, 0); // stands on the ground: y from 0 to 1
  const cylinder = new CylinderGeometry(0.5, 0.5, 1, 12);
  cylinder.translate(0, 0.5, 0);
  const roundCrown = new IcosahedronGeometry(1, 1);
  const coneCrown = new ConeGeometry(1, 2.4, 8);
  coneCrown.translate(0, 1.2, 0);
  // A four-sided roof, turned so its sides line up with the walls; scaled to the house by the kit.
  const hipRoof = new ConeGeometry(Math.SQRT1_2, 1, 4, 1);
  hipRoof.rotateY(Math.PI / 4);
  hipRoof.translate(0, 0.5, 0);

  const material = (name: string, make: () => MeshStandardMaterial) => {
    let found = materials.get(name);
    if (!found) {
      found = make();
      materials.set(name, found);
    }
    return found;
  };

  const plain: Kitbag["plain"] = (colour, options = {}) =>
    material(
      `plain-${colour.getHexString()}-${options.roughness ?? 0.85}-${options.metalness ?? 0}-${options.opacity ?? 1}`,
      () =>
        new MeshStandardMaterial({
          color: colour,
          roughness: options.roughness ?? 0.85,
          metalness: options.metalness ?? 0,
          transparent: (options.opacity ?? 1) < 1,
          opacity: options.opacity ?? 1,
          depthWrite: (options.opacity ?? 1) >= 1,
        }),
    );

  const facade: Kitbag["facade"] = (kind, wall, glass) =>
    material(`facade-${kind}-${wall}-${glass}`, () => {
      const wallColour = palette.walls[wall % palette.walls.length] ?? palette.site;
      const glassColour = palette.glass[glass % palette.glass.length] ?? palette.water;
      const canvas = drawFacade(
        kind,
        palette.css(wallColour),
        palette.css(glassColour),
        palette.css(palette.frame),
        palette.css(palette.band),
        palette.css(palette.door),
      );
      if (!canvas) return new MeshStandardMaterial({ color: wallColour, roughness: 0.8 });
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      texture.wrapS = RepeatWrapping;
      texture.wrapT = RepeatWrapping;
      texture.anisotropy = 4;
      textures.push(texture);
      return new MeshStandardMaterial({
        map: texture,
        roughness: kind === "glass" ? 0.25 : 0.8,
        metalness: kind === "glass" ? 0.35 : 0.02,
      });
    });

  return {
    palette,
    box,
    cylinder,
    roundCrown,
    coneCrown,
    hipRoof,
    material,
    plain,
    facade,
    dispose: () => {
      for (const one of materials.values()) one.dispose();
      for (const texture of textures) texture.dispose();
      box.dispose();
      cylinder.dispose();
      roundCrown.dispose();
      coneCrown.dispose();
      hipRoof.dispose();
      materials.clear();
    },
  };
}

/**
 * A box whose texture repeats once per bay across and once per floor up, for a tower's body. Each tower gets its own
 * geometry (its size sets the repeats); the material is shared by every tower of the same builder.
 */
export function facadeBox(
  width: number,
  height: number,
  depth: number,
  floors: number,
): BufferGeometry {
  const geometry = new BoxGeometry(width, height, depth);
  geometry.translate(0, height / 2, 0);
  const uv = geometry.getAttribute("uv");
  const normal = geometry.getAttribute("normal");
  for (let index = 0; index < uv.count; index += 1) {
    const nx = Math.abs(normal.getX(index));
    const ny = Math.abs(normal.getY(index));
    const across = ny > 0.5 ? 0 : nx > 0.5 ? depth / BAY_WIDTH : width / BAY_WIDTH;
    if (ny > 0.5) {
      // Top and bottom: a plain patch of wall (the corner of the picture).
      uv.setXY(index, 0.02, 0.5);
    } else {
      uv.setXY(index, uv.getX(index) * Math.max(1, Math.round(across)), uv.getY(index) * floors);
    }
  }
  uv.needsUpdate = true;
  return geometry;
}

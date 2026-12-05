import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  ConeGeometry,
  DataTexture,
  CylinderGeometry,
  IcosahedronGeometry,
  LinearFilter,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  type BufferGeometry,
  type Color,
  type Texture,
} from "three";
import { seededRandom } from "../plan/random";
import type { ScenePalette } from "./colours";
import { drawSign, signName } from "./sign";

/**
 * Shared shapes, materials and facade pictures for the drawing kits (ADR-234). One copy of each, made the first time
 * a kit asks, so a city of many buildings shares a handful of materials. Facades are small pictures drawn on a canvas
 * (wall, framed glass windows, floor band, balcony line) and repeated across a tower's faces.
 */

/** Width of one facade bay (a window and its wall), in metres; the facade picture is one bay by one floor. */
export const BAY_WIDTH = 3.6;

/**
 * The evening's lit windows: a glow picture of GLOW_TILE bays by GLOW_TILE floors, some windows lit and some dark,
 * laid over a tower's facade (the facade picture repeats every bay, the glow picture every GLOW_TILE bays), so the lit
 * windows do not line up in a grid.
 */
export const GLOW_TILE = 8;
/** About this share of a tower's windows is lit in the evening. */
export const LIT_SHARE = 0.45;
/** How strongly lit windows glow. */
const GLOW_STRENGTH = 1.5;
/** How strongly the builder's name glows in the evening. */
const SIGN_GLOW_STRENGTH = 1.2;

export type Kitbag = {
  palette: ScenePalette;
  box: BufferGeometry;
  cylinder: BufferGeometry;
  roundCrown: BufferGeometry;
  coneCrown: BufferGeometry;
  hipRoof: BufferGeometry;
  /** A flat round disc of radius 1 lying on the ground, facing up (a street light's pool of light). */
  disc: BufferGeometry;
  /** A flat square of side 1 standing upright, facing south (+z), from the ground up to 1 (a sign's face). */
  plane: BufferGeometry;
  material: (name: string, make: () => MeshStandardMaterial) => MeshStandardMaterial;
  plain: (
    colour: Color,
    options?: { roughness?: number; metalness?: number; opacity?: number },
  ) => MeshStandardMaterial;
  /**
   * The facade material of a builder's walls and glass. In the evening its windows glow (lit: false gives the day
   * material, for faces that have no windows, such as a tower's roof).
   */
  facade: (
    kind: FacadeKind,
    wall: number,
    glass: number,
    options?: { lit?: boolean },
  ) => MeshStandardMaterial;
  /** The scene is drawn in the evening (strong devices only): windows glow and street lights are drawn. */
  evening: boolean;
  /** A soft round spot, full in the middle and fading to nothing at the edge (made once). */
  glowSpot: () => Texture;
  /**
   * The material of a builder's sign: the name drawn on a board, one per name, made the first time and disposed with
   * the kitbag. In the evening its letters glow. Null for an empty name (a guest's made-up city) or without a canvas.
   */
  sign: (name: string) => MeshStandardMaterial | null;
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

/**
 * Which windows of a glow picture are lit: GLOW_TILE x GLOW_TILE cells (row 0 at the top), the same for the same seed.
 * The bottom-left cell is always lit: a building whose faces show only one cell (a clubhouse) shows that one.
 */
export function litWindows(seed: string, share = LIT_SHARE): boolean[][] {
  const random = seededRandom(seed);
  return Array.from({ length: GLOW_TILE }, (_, row) =>
    Array.from(
      { length: GLOW_TILE },
      (_, column) => (row === GLOW_TILE - 1 && column === 0) || random() < share,
    ),
  );
}

/**
 * Draws the evening glow of a facade on a canvas: black where nothing glows, warm light where a window is lit. Flats
 * and glass get GLOW_TILE x GLOW_TILE bays with some windows lit (glass offices in a cooler white); the lobby and a
 * villa are one picture each, lit as a whole.
 */
function drawGlow(kind: FacadeKind, seed: string, palette: ScenePalette): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  const tiled = kind === "flats" || kind === "glass";
  const cell = tiled ? 64 : 128;
  const size = tiled ? cell * GLOW_TILE : cell;
  canvas.width = size;
  canvas.height = size;
  const paint = canvas.getContext("2d");
  if (!paint) return null;
  // A new canvas is clear (no light): only what is painted on it glows.
  const warm = palette.css(palette["window-lit"]);
  const soft = palette.css(palette["window-lit-3"]);
  const white = palette.css(palette["window-lit-2"]);
  // Sizes below are in 128ths of a bay, as the facade pictures are drawn.
  const rect = (left: number, top: number, width: number, height: number, unit: number) =>
    paint.fillRect(left * unit, top * unit, width * unit, height * unit);
  // Window frames stay dark: cleared back to no light.
  const frame = (left: number, top: number, width: number, height: number, unit: number) =>
    paint.clearRect(left * unit, top * unit, width * unit, height * unit);
  if (kind === "lobby") {
    paint.fillStyle = soft;
    rect(10, 14, 108, 114, 1);
    frame(62, 14, 4, 114, 1);
    return canvas;
  }
  if (kind === "villa") {
    paint.fillStyle = warm;
    rect(21, 75, 38, 34, 1);
    paint.fillStyle = soft;
    rect(79, 13, 28, 34, 1);
    return canvas;
  }
  const random = seededRandom(`${seed}-shade`);
  const unit = cell / 128;
  litWindows(seed).forEach((row, rowIndex) =>
    row.forEach((lit, column) => {
      if (!lit) return;
      paint.save();
      paint.translate(column * cell, rowIndex * cell);
      paint.globalAlpha = 0.65 + random() * 0.35;
      if (kind === "glass") {
        paint.fillStyle = white;
        rect(5, 0, 120, 116, unit);
      } else {
        paint.fillStyle = random() < 0.7 ? warm : soft;
        // Now and then only one half of the window is lit (a curtain drawn over the other).
        const half = random() < 0.2;
        rect(20, 22, half ? 44 : 88, 74, unit);
        frame(62, 22, 4, 74, unit);
        frame(20, 56, 88, 3, unit);
      }
      paint.restore();
    }),
  );
  return canvas;
}

/** The side of the glow spot picture, in pixels. */
const SPOT_SIZE = 64;

/**
 * A soft round spot as numbers (no colours): full in the middle, falling off smoothly to nothing at the edge. Used as
 * a mask (how much light, and how much shows), so its values are light amounts, not design colours.
 */
export function spotValues(size = SPOT_SIZE): Uint8Array {
  const values = new Uint8Array(size * size * 4);
  const middle = (size - 1) / 2;
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const reach = Math.min(Math.hypot(column - middle, row - middle) / (size / 2), 1);
      const amount = Math.round(255 * Math.pow(1 - reach, 2));
      const at = (row * size + column) * 4;
      values.fill(amount, at, at + 3);
      values[at + 3] = 255;
    }
  }
  return values;
}

function makeSpot(): Texture {
  const texture = new DataTexture(spotValues(), SPOT_SIZE, SPOT_SIZE, RGBAFormat);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function makeKitbag(palette: ScenePalette, options: { evening?: boolean } = {}): Kitbag {
  const evening = options.evening ?? false;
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
  const disc = new CircleGeometry(1, 24);
  disc.rotateX(-Math.PI / 2);
  const plane = new PlaneGeometry(1, 1);
  plane.translate(0, 0.5, 0);
  const signs = new Map<string, MeshStandardMaterial | null>();
  let spot: Texture | null = null;
  const glowSpot = () => {
    if (!spot) {
      spot = makeSpot();
      textures.push(spot);
    }
    return spot;
  };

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

  const dayFacade = (kind: FacadeKind, wall: number, glass: number) =>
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

  /** The day material with lit windows on top: the same picture, plus a glow picture as its emissive map. */
  const litFacade = (kind: FacadeKind, wall: number, glass: number) =>
    material(`facade-lit-${kind}-${wall}-${glass}`, () => {
      const day = dayFacade(kind, wall, glass);
      const canvas = drawGlow(kind, `glow-${kind}-${wall}-${glass}`, palette);
      if (!canvas) return day;
      const glow = new CanvasTexture(canvas);
      glow.colorSpace = SRGBColorSpace;
      glow.wrapS = RepeatWrapping;
      glow.wrapT = RepeatWrapping;
      glow.anisotropy = 4;
      if (kind === "flats" || kind === "glass") glow.repeat.set(1 / GLOW_TILE, 1 / GLOW_TILE);
      textures.push(glow);
      const lit = day.clone();
      lit.emissive.setRGB(1, 1, 1);
      lit.emissiveMap = glow;
      lit.emissiveIntensity = GLOW_STRENGTH;
      return lit;
    });

  const facade: Kitbag["facade"] = (kind, wall, glass, choice = {}) =>
    evening && choice.lit !== false ? litFacade(kind, wall, glass) : dayFacade(kind, wall, glass);

  const signTexture = (canvas: HTMLCanvasElement) => {
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    textures.push(texture);
    return texture;
  };

  const makeSign = (name: string): MeshStandardMaterial | null => {
    const canvas = drawSign(name, palette, false);
    if (!canvas) return null;
    const made = new MeshStandardMaterial({ map: signTexture(canvas), roughness: 0.6 });
    const glow = evening ? drawSign(name, palette, true) : null;
    if (glow) {
      made.emissive.setRGB(1, 1, 1);
      made.emissiveMap = signTexture(glow);
      made.emissiveIntensity = SIGN_GLOW_STRENGTH;
    }
    return made;
  };

  const sign: Kitbag["sign"] = (name) => {
    const key = signName(name);
    if (!key) return null;
    if (!signs.has(key)) signs.set(key, makeSign(key));
    return signs.get(key) ?? null;
  };

  return {
    palette,
    box,
    cylinder,
    roundCrown,
    coneCrown,
    hipRoof,
    disc,
    plane,
    material,
    plain,
    facade,
    evening,
    glowSpot,
    sign,
    dispose: () => {
      for (const one of materials.values()) one.dispose();
      for (const one of signs.values()) one?.dispose();
      for (const texture of textures) texture.dispose();
      box.dispose();
      cylinder.dispose();
      roundCrown.dispose();
      coneCrown.dispose();
      hipRoof.dispose();
      disc.dispose();
      plane.dispose();
      materials.clear();
      signs.clear();
    },
  };
}

/**
 * A box whose texture repeats once per bay across and once per floor up, for a tower's body. Each tower gets its own
 * geometry (its size sets the repeats); the material is shared by every tower of the same builder. `shift` moves
 * each face's picture by whole bays and floors: the day picture (one bay by one floor) looks the same, but the
 * evening's lit windows fall differently on every face and every tower.
 */
export function facadeBox(
  width: number,
  height: number,
  depth: number,
  floors: number,
  shift = 0,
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
      // A box has four corners per face, the faces in the order +x, -x, +y, -y, +z, -z.
      const face = Math.floor(index / 4);
      const moved = Math.abs(Math.round(shift)) + face * 3;
      uv.setXY(
        index,
        uv.getX(index) * Math.max(1, Math.round(across)) + (moved % GLOW_TILE),
        uv.getY(index) * floors + ((moved * 5) % GLOW_TILE),
      );
    }
  }
  uv.needsUpdate = true;
  return geometry;
}

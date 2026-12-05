// @vitest-environment jsdom
import {
  Box3,
  Color,
  EquirectangularReflectionMapping,
  Group,
  InstancedMesh,
  Matrix4,
  Scene,
  SRGBColorSpace,
  Texture,
  Vector3,
  type MeshStandardMaterial,
  type Object3D,
} from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clipPlanes } from "../camera/clip";
import { planCity } from "../plan/world";
import { QUALITY, settingsFor, type QualityLevel } from "../quality";
import { SAMPLE_CHENNAI, SAMPLE_PROJECTS } from "../sample";
import { Batches } from "../scene/batches";
import { readPalette } from "../scene/colours";
import type { KitContext } from "../scene/kits/kit";
import { SHADE_LIFT, SHADE_REACH_MAX, shadeFootprint, shadeReach } from "../scene/kits/shade";
import { addLights, fogRange } from "../scene/light";
import {
  GRAIN_LOW,
  grainValues,
  makeKitbag,
  shadeValues,
  shineValues,
  SURFACES,
} from "../scene/materials";
import { FLAT_PARTS, flatOffset, flatTop, type FlatPart } from "../scene/site-layers";
import { skyBands, skyColour, skyTexture, skyValues } from "../scene/sky";
import { drawWorld } from "../scene/world";

/** jsdom has no 2D canvas: a stand-in that accepts every drawing call (facade pictures, gradients) and draws nothing. */
function fakeContext(): CanvasRenderingContext2D {
  const state: Record<string | symbol, unknown> = {
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    measureText: () => ({ width: 10 }),
  };
  return new Proxy(state, {
    get: (target, key) => (key in target ? target[key] : () => undefined),
    set: (target, key, value) => {
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => fakeContext() as never,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

const palette = readPalette(null);
// Distinct colours, so the tests can tell the sky's bands apart (the token-less palette is all one grey).
const bands = {
  top: new Color(0, 0, 1),
  middle: new Color(0, 1, 0),
  horizon: new Color(1, 0, 0),
  ground: new Color(1, 1, 0),
  glow: new Color(1, 1, 1),
  glowStrength: 0.35,
};

/** Every instanced part of a drawn world, by name. */
function parts(root: Object3D): Map<string, InstancedMesh> {
  const found = new Map<string, InstancedMesh>();
  root.traverse((object) => {
    if (object instanceof InstancedMesh) found.set(object.name, object);
  });
  return found;
}

/** Every copy of an instanced part, as the box it fills in the world. */
function boxesOf(mesh: InstancedMesh): Box3[] {
  mesh.geometry.computeBoundingBox();
  const shape = mesh.geometry.boundingBox ?? new Box3();
  const matrix = new Matrix4();
  return Array.from({ length: mesh.count }, (_, index) => {
    mesh.getMatrixAt(index, matrix);
    return shape.clone().applyMatrix4(matrix);
  });
}

function drawn(level: QualityLevel) {
  const quality = QUALITY[level];
  const bag = makeKitbag(palette, { realistic: quality.realistic });
  const world = drawWorld(
    planCity([...SAMPLE_PROJECTS, ...SAMPLE_CHENNAI], "chennai"),
    bag,
    quality,
  );
  return { bag, world };
}

describe("UT-explore-finish-level: the real-looking finish is for strong devices only (plan step 7)", () => {
  it("turns the finish on for strong devices and leaves normal and weak as they were", () => {
    expect(QUALITY.strong.realistic).toBe(true);
    expect(QUALITY.normal.realistic).toBe(false);
    expect(QUALITY.weak.realistic).toBe(false);
  });

  it("leaves the finish out of fixed Design Lab pictures that ask for the plain look, keeping the rest", () => {
    expect(settingsFor("strong")).toBe(QUALITY.strong);
    expect(settingsFor("strong", false)).toEqual({ ...QUALITY.strong, realistic: false });
    expect(settingsFor("strong", false)).toBe(settingsFor("strong", false));
    expect(settingsFor("weak", false)).toBe(QUALITY.weak);
  });

  it("keeps the plain kitbag (normal and weak) free of reflections, shine pictures and grain", () => {
    const bag = makeKitbag(palette);
    expect(bag.realistic).toBe(false);
    expect(bag.environment()).toBeNull();
    const facade = bag.facade("flats", 0, 0);
    expect(facade.roughnessMap).toBeNull();
    expect(facade.envMap).toBeNull();
    expect(bag.plain(palette.sea, { roughness: 0.25 }).envMap).toBeNull();
    bag.dispose();
  });
});

describe("UT-explore-finish-sky: a sky gradient with haze at the horizon", () => {
  it("is the fog's colour at the horizon, the top colour overhead and the ground's colour below for reflections", () => {
    const close = (colour: Color, expected: Color) => {
      expect(colour.r).toBeCloseTo(expected.r, 3);
      expect(colour.g).toBeCloseTo(expected.g, 3);
      expect(colour.b).toBeCloseTo(expected.b, 3);
    };
    close(skyColour(bands, 0, -1, 0), bands.horizon);
    close(skyColour(bands, 1, -1, 0), bands.top);
    close(skyColour(bands, -1, -1, 1), bands.ground);
    // The background hides its lower half under the ground: there it stays the horizon's colour.
    close(skyColour(bands, -1, -1, 0), bands.horizon);
    // Towards the sun the sky glows.
    const sunward = skyColour(bands, 0.5, 1, 0);
    const away = skyColour(bands, 0.5, -1, 0);
    expect(sunward.b + sunward.r).toBeGreaterThan(away.b + away.r);
  });

  it("takes the day's horizon from the fog and the evening's from the night fog", () => {
    expect(skyBands(palette, "day").horizon).toBe(palette.fog);
    expect(skyBands(palette, "day").top).toBe(palette["sky-top"]);
    expect(skyBands(palette, "evening").horizon).toBe(palette["night-fog"]);
    expect(skyBands(palette, "evening").top).toBe(palette["night-sky-top"]);
  });

  it("lays the panorama out as three reads it: the first row straight down, the last straight up", () => {
    const width = 16;
    const height = 8;
    const values = skyValues({ ...bands, glowStrength: 0 }, width, height, 1);
    expect(values.length).toBe(width * height * 4);
    const pixel = (row: number, column: number) => {
      const at = (row * width + column) * 4;
      return [values[at], values[at + 1], values[at + 2], values[at + 3]];
    };
    expect(pixel(0, 3)).toEqual([255, 255, 0, 255]);
    expect(pixel(height - 1, 3)[2]).toBeGreaterThan(200);
    expect(pixel(height - 1, 3)[0]).toBeLessThan(40);
    const texture = skyTexture(bands, { width, height }, 0);
    expect(texture.mapping).toBe(EquirectangularReflectionMapping);
    expect(texture.colorSpace).toBe(SRGBColorSpace);
    texture.dispose();
  });

  it("uses the sky picture as the background on strong devices only, and frees it", () => {
    const strong = new Scene();
    const lights = addLights(strong, palette, QUALITY.strong);
    expect(strong.background).toBeInstanceOf(Texture);
    const picture = strong.background as Texture;
    const freed = vi.fn();
    picture.addEventListener("dispose", freed);
    lights.dispose();
    expect(freed).toHaveBeenCalledOnce();
    const weak = new Scene();
    addLights(weak, palette, QUALITY.weak).dispose();
    expect(weak.background).toBeInstanceOf(Color);
  });

  it("starts the haze nearer but ends it where the fog ends, always before the camera's far plane", () => {
    for (let radius = 40; radius <= 20000; radius *= 1.5) {
      const haze = fogRange(radius, true);
      const plain = fogRange(radius);
      expect(haze.near).toBeLessThan(plain.near);
      expect(haze.far).toBe(plain.far);
      expect(haze.near).toBeLessThan(haze.far);
      expect(clipPlanes(radius).far).toBeGreaterThanOrEqual(haze.far);
    }
  });
});

describe("UT-explore-finish-materials: glass mirrors the sky, walls stay matt", () => {
  it("makes a flats facade's window glass smooth and metal-like and its wall rough, lined up with the picture", () => {
    const size = 128;
    const values = shineValues("flats", size);
    // A point in the canvas picture (from its top-left) and its shine; the values' first row is the bottom.
    const shine = (left: number, top: number) => {
      const at = ((size - 1 - top) * size + left) * 4;
      return { roughness: (values[at + 1] ?? 0) / 255, metalness: (values[at + 2] ?? 0) / 255 };
    };
    expect(shine(40, 40).roughness).toBeCloseTo(SURFACES.glass.roughness, 2);
    expect(shine(40, 40).metalness).toBeCloseTo(SURFACES.glass.metalness, 2);
    expect(shine(4, 40).roughness).toBeCloseTo(SURFACES.wall.roughness, 2);
    expect(shine(4, 40).metalness).toBe(0);
    expect(shine(64, 40).roughness).toBeCloseTo(SURFACES.frame.roughness, 2);
    expect(shine(64, 120).roughness).toBeCloseTo(SURFACES.band.roughness, 2);
  });

  it("makes an office's glass curtain smooth almost everywhere", () => {
    const values = shineValues("glass", 64);
    let smooth = 0;
    for (let at = 0; at < values.length; at += 4) if ((values[at + 1] ?? 255) < 64) smooth += 1;
    expect(smooth / (values.length / 4)).toBeGreaterThan(0.8);
  });

  it("gives strong facades the shine pictures and the sky to reflect, also lit in the evening", () => {
    const bag = makeKitbag(palette, { realistic: true, evening: true });
    const environment = bag.environment();
    expect(environment).not.toBeNull();
    for (const kind of ["flats", "glass", "villa", "lobby"] as const) {
      const day = bag.facade(kind, 1, 2, { lit: false });
      expect(day.roughnessMap, kind).not.toBeNull();
      expect(day.metalnessMap, kind).toBe(day.roughnessMap);
      expect(day.envMap, kind).toBe(environment);
      const lit = bag.facade(kind, 1, 2);
      expect(lit.envMap, kind).toBe(environment);
      expect(lit.emissiveMap, kind).not.toBeNull();
    }
    expect(bag.facade("glass", 0, 0).envMapIntensity).toBeGreaterThan(
      bag.facade("flats", 0, 0).envMapIntensity,
    );
    // Smooth plain parts reflect the sky; rough ones do not.
    expect(bag.plain(palette.sea, { roughness: 0.25 }).envMap).toBe(environment);
    expect(bag.plain(palette.roof).envMap).toBeNull();
    bag.dispose();
  });

  it("varies the ground with a soft grain that never darkens it below GRAIN_LOW and repeats the same", () => {
    const values = grainValues(32);
    const amounts = new Set<number>();
    for (let at = 0; at < values.length; at += 4) {
      const amount = values[at] ?? 0;
      expect(amount).toBeGreaterThanOrEqual(Math.floor(GRAIN_LOW * 255));
      expect(amount).toBeLessThanOrEqual(255);
      amounts.add(amount);
    }
    expect(amounts.size).toBeGreaterThan(8);
    expect(grainValues(32)).toEqual(values);
  });

  it("gives paving and lawns the grain, and the pool's water the sky, keeping each layer's offset", () => {
    const { bag, world } = drawn("strong");
    const found = parts(world.root);
    const ground = found.get("site-ground");
    const material = ground?.material as MeshStandardMaterial | undefined;
    expect(material?.map).not.toBeNull();
    expect(material?.polygonOffsetUnits).toBe(flatOffset("site-ground").units);
    const water = found.get("pool-water")?.material as MeshStandardMaterial | undefined;
    expect(water?.envMap).toBe(bag.environment());
    bag.dispose();
  });
});

describe("UT-explore-finish-shade: soft shadows where buildings meet the ground", () => {
  it("is darkest at a wall's foot and corner and fades to nothing a reach away", () => {
    const size = 16;
    const values = shadeValues(size);
    const at = (row: number, column: number) => values[(row * size + column) * 4] ?? -1;
    expect(at(0, 0)).toBe(255);
    expect(at(0, size - 1)).toBe(0);
    expect(at(size - 1, size - 1)).toBe(0);
    for (let column = 1; column < size; column += 1)
      expect(at(0, column)).toBeLessThanOrEqual(at(0, column - 1));
  });

  it("reaches further from taller buildings, within its limits", () => {
    expect(shadeReach(3)).toBeLessThan(shadeReach(30));
    expect(shadeReach(300)).toBe(SHADE_REACH_MAX);
  });

  it.each([0, Math.PI / 2, 0.4])(
    "rings a footprint with four strips and four corners, outside the walls and clear of the building (turn %s)",
    (turn) => {
      const bag = makeKitbag(palette, { realistic: true });
      const batches = new Batches();
      const group = new Group();
      const context = {
        bag,
        batches,
        group,
        quality: "strong",
        shadows: true,
        pick: { projectId: "project", builderId: "builder" },
        east: 100,
        south: 50,
        plan: {} as never,
        towerMeshes: [],
      } satisfies KitContext;
      const footprint = { east: 0, south: 0, width: 20, depth: 10, height: 40, turn };
      shadeFootprint(context, footprint);
      batches.build(group, true);
      const found = parts(group);
      const edges = found.get("shade-edge");
      const corners = found.get("shade-corner");
      expect(edges?.count).toBe(4);
      expect(corners?.count).toBe(4);
      const reach = shadeReach(footprint.height);
      const all = [...boxesOf(edges as InstancedMesh), ...boxesOf(corners as InstancedMesh)];
      const union = all.reduce((total, box) => total.union(box), new Box3());
      // Turned, the ring's box grows; unturned it is the footprint plus the reach on every side.
      if (turn === 0 || turn === Math.PI / 2) {
        const halfX = turn === 0 ? 10 : 5;
        const halfZ = turn === 0 ? 5 : 10;
        expect(union.min.x).toBeCloseTo(100 - halfX - reach, 4);
        expect(union.max.x).toBeCloseTo(100 + halfX + reach, 4);
        expect(union.min.z).toBeCloseTo(50 - halfZ - reach, 4);
        expect(union.max.z).toBeCloseTo(50 + halfZ + reach, 4);
        // No piece lies over the building's own footprint.
        const inside = new Box3(
          new Vector3(100 - halfX + 0.01, SHADE_LIFT - 1, 50 - halfZ + 0.01),
          new Vector3(100 + halfX - 0.01, SHADE_LIFT + 1, 50 + halfZ - 0.01),
        );
        for (const box of all) expect(box.intersectsBox(inside)).toBe(false);
      }
      for (const box of all) {
        expect(box.min.y).toBeCloseTo(SHADE_LIFT, 5);
        expect(box.max.y).toBeCloseTo(SHADE_LIFT, 5);
      }
      bag.dispose();
    },
  );

  it("lies above every flat layer of a site, so it never fights them", () => {
    const highest = Math.max(...(Object.keys(FLAT_PARTS) as FlatPart[]).map(flatTop));
    expect(SHADE_LIFT).toBeGreaterThan(highest + 0.01);
  });

  it("is drawn round the samples' buildings on the strong level only", () => {
    const strong = drawn("strong");
    // One instanced mesh per builder: add them all up.
    const meshes = (name: string) => {
      const list: InstancedMesh[] = [];
      strong.world.root.traverse((object) => {
        if (object instanceof InstancedMesh && object.name === name) list.push(object);
      });
      return list;
    };
    const count = (name: string) => meshes(name).reduce((total, mesh) => total + mesh.count, 0);
    expect(count("shade-edge")).toBeGreaterThan(40);
    expect(count("shade-corner")).toBe(count("shade-edge"));
    expect(count("shade-edge") % 4).toBe(0);
    // None of it is a stray low flat part (scene/site-layers.ts): it lies above them all.
    for (const mesh of meshes("shade-edge"))
      for (const box of boxesOf(mesh)) expect(box.min.y).toBeGreaterThan(0.15);
    strong.bag.dispose();
    for (const level of ["normal", "weak"] as const) {
      const plain = drawn(level);
      const names = [...parts(plain.world.root).keys()];
      expect(names, level).not.toContain("shade-edge");
      expect(names, level).not.toContain("shade-corner");
      plain.bag.dispose();
    }
  });
});

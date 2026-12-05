// @vitest-environment jsdom
import { Group, InstancedMesh, Matrix4, Vector3, type Object3D, type Texture } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { madeUpCity } from "../made-up";
import { FLOOR_HEIGHT, GROUND_FLOOR_HEIGHT, planSite } from "../plan/shape";
import { planCity } from "../plan/world";
import { QUALITY } from "../quality";
import { SAMPLE_PROJECTS } from "../sample";
import { Batches } from "../scene/batches";
import { readPalette } from "../scene/colours";
import type { KitContext } from "../scene/kits/kit";
import { SIGN_LIFT, SIGN_WIDTH, signKit, signSize } from "../scene/kits/sign";
import { makeKitbag } from "../scene/materials";
import {
  fitSignText,
  SIGN_LARGEST,
  SIGN_PIXELS,
  SIGN_ROOM,
  SIGN_SMALLEST,
  signFont,
  type MeasureText,
} from "../scene/sign";
import { drawWorld } from "../scene/world";

/** A pretend font: every letter is 0.55 of the size wide. */
const WIDTH_SHARE = 0.55;
const measure: MeasureText = (text, size) => Array.from(text).length * size * WIDTH_SHARE;
const ROOM = SIGN_PIXELS.width * SIGN_ROOM;
const LARGEST = Math.round(SIGN_PIXELS.height * SIGN_LARGEST);
const SMALLEST = Math.round(SIGN_PIXELS.height * SIGN_SMALLEST);

/** What the fake canvas was asked to write, in order. */
let written: string[] = [];

/**
 * jsdom has no 2D canvas: a stand-in that measures with the pretend font, remembers the text it writes, and accepts
 * every other drawing call (facade pictures, gradients) without drawing.
 */
function fakeContext(): CanvasRenderingContext2D {
  const state: Record<string | symbol, unknown> = {
    font: signFont(10, "sans-serif"),
    measureText: (text: string) => {
      const size = Number(/(\d+)px/.exec(String(state.font))?.[1] ?? 10);
      return { width: measure(text, size) };
    },
    fillText: (text: string) => {
      written.push(text);
    },
    createLinearGradient: () => ({ addColorStop: () => undefined }),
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
  written = [];
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => fakeContext() as never,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Every instanced part in a drawn world, by name. */
function parts(root: Object3D): Map<string, InstancedMesh> {
  const found = new Map<string, InstancedMesh>();
  root.traverse((object) => {
    if (object instanceof InstancedMesh) found.set(object.name, object);
  });
  return found;
}

describe("UT-explore-sign-fit: a builder's name fits its board (plan step 7)", () => {
  it("draws a short name at the largest size", () => {
    expect(fitSignText("Sample Builder A", measure, ROOM, LARGEST, SMALLEST)).toEqual({
      text: "Sample Builder A",
      size: LARGEST,
    });
  });

  it("shrinks a longer name until it fits, never below the smallest size", () => {
    const name = "Lakshmi Homes and Developers";
    expect(measure(name, LARGEST)).toBeGreaterThan(ROOM);
    const fitted = fitSignText(name, measure, ROOM, LARGEST, SMALLEST);
    expect(fitted?.text).toBe(name);
    expect(fitted?.size).toBeLessThan(LARGEST);
    expect(fitted?.size).toBeGreaterThanOrEqual(SMALLEST);
    expect(measure(name, fitted?.size ?? LARGEST)).toBeLessThanOrEqual(ROOM);
  });

  it("clips a name still too long at the smallest size, ending it with an ellipsis", () => {
    const name = "Sri Venkateswara Lakshmi Narasimha Homes and Infrastructure Developers";
    const fitted = fitSignText(name, measure, ROOM, LARGEST, SMALLEST);
    expect(fitted?.size).toBe(SMALLEST);
    expect(fitted?.text.endsWith("…")).toBe(true);
    expect(name.startsWith(fitted?.text.slice(0, -1) ?? "-")).toBe(true);
    expect(measure(fitted?.text ?? "", SMALLEST)).toBeLessThanOrEqual(ROOM);
  });

  it("gives nothing for an empty name, and tidies spaces", () => {
    expect(fitSignText("", measure, ROOM, LARGEST, SMALLEST)).toBeNull();
    expect(fitSignText("   ", measure, ROOM, LARGEST, SMALLEST)).toBeNull();
    expect(fitSignText("  Sample   Builder  ", measure, ROOM, LARGEST, SMALLEST)?.text).toBe(
      "Sample Builder",
    );
  });

  it("writes the fitted name on the board's picture", () => {
    const bag = makeKitbag(readPalette(null));
    bag.sign("Sri Venkateswara Lakshmi Narasimha Homes and Infrastructure Developers");
    expect(written).toHaveLength(1);
    expect(written[0]?.endsWith("…")).toBe(true);
    expect(measure(written[0] ?? "", SMALLEST)).toBeLessThanOrEqual(ROOM);
  });
});

describe("UT-explore-sign-material: one sign material per builder, freed with the kitbag (plan step 7)", () => {
  it("makes the material once per name and shares it", () => {
    const bag = makeKitbag(readPalette(null));
    const first = bag.sign("Sample Builder A");
    expect(first).not.toBeNull();
    expect(bag.sign("Sample Builder A")).toBe(first);
    expect(bag.sign("  Sample  Builder A ")).toBe(first);
    expect(bag.sign("Sample Builder B")).not.toBe(first);
    expect(written).toEqual(["Sample Builder A", "Sample Builder B"]);
  });

  it("draws nothing for an empty name", () => {
    const bag = makeKitbag(readPalette(null));
    expect(bag.sign("")).toBeNull();
    expect(bag.sign("  ")).toBeNull();
    expect(written).toEqual([]);
  });

  it("frees the material and its pictures with the kitbag", () => {
    const bag = makeKitbag(readPalette(null), { evening: true });
    const material = bag.sign("Sample Builder A");
    const pictures = [material?.map, material?.emissiveMap].filter(
      (one): one is Texture => one != null,
    );
    expect(pictures).toHaveLength(2);
    const freed: unknown[] = [];
    material?.addEventListener("dispose", () => freed.push(material));
    for (const picture of pictures) picture.addEventListener("dispose", () => freed.push(picture));
    bag.dispose();
    expect(freed).toHaveLength(3);
  });

  it("lights the letters only in the evening", () => {
    expect(makeKitbag(readPalette(null)).sign("Sample Builder A")?.emissiveMap).toBeNull();
    const lit = makeKitbag(readPalette(null), { evening: true }).sign("Sample Builder A");
    expect(lit?.emissiveMap).not.toBeNull();
    expect(lit?.emissiveIntensity).toBeGreaterThan(0);
  });
});

describe("UT-explore-sign-kit: the board stands on the roof's front edge (plan step 7)", () => {
  const project = SAMPLE_PROJECTS.find((one) => one.propertyType === "apartment");
  const plan = planSite(project ?? (SAMPLE_PROJECTS[0] as never));

  function drawOne(name: string) {
    const batches = new Batches();
    const group = new Group();
    const tower = plan.towers[0];
    if (!tower) throw new Error("the sample has towers");
    const context: KitContext = {
      bag: makeKitbag(readPalette(null)),
      batches,
      group,
      quality: "strong",
      shadows: false,
      pick: { projectId: plan.projectId, builderId: "builder" },
      east: 0,
      south: 0,
      plan,
      builderName: name,
      towerMeshes: [],
    };
    signKit.draw(context, tower);
    batches.build(group, false);
    return { tower, meshes: parts(group) };
  }

  it("draws on strong and normal devices", () => {
    expect(signKit.levels).toEqual(["strong", "normal"]);
  });

  it("is a share of the tower's width, between the narrowest and widest", () => {
    for (const width of [6, 12.4, 19.6, 26, 40]) {
      const size = signSize({ width });
      expect(size.width).toBeGreaterThanOrEqual(SIGN_WIDTH.least);
      expect(size.width).toBeLessThanOrEqual(SIGN_WIDTH.most);
      expect(size.width / size.height).toBeCloseTo(SIGN_PIXELS.width / SIGN_PIXELS.height);
    }
    for (const tower of plan.towers) expect(signSize(tower).width).toBeLessThan(tower.width);
  });

  it("stands above the parapet, inside the roof's front edge, its face towards the gate", () => {
    const { tower, meshes } = drawOne("Sample Builder A");
    const face = meshes.get("sign-face");
    const board = meshes.get("sign-board");
    expect(face?.count).toBe(1);
    expect(meshes.get("sign-post")?.count).toBe(2);
    const at = (mesh: InstancedMesh | undefined) => {
      const matrix = new Matrix4();
      mesh?.getMatrixAt(0, matrix);
      return new Vector3().setFromMatrixPosition(matrix);
    };
    const roofTop = GROUND_FLOOR_HEIGHT + tower.floors * FLOOR_HEIGHT;
    const front = tower.south + tower.depth / 2;
    expect(at(board).y).toBeCloseTo(roofTop + SIGN_LIFT, 5);
    // The face is just in front of the board, and both stay behind the front edge and clear of the roof garden.
    expect(at(face).z).toBeGreaterThan(at(board).z);
    expect(at(face).z).toBeLessThan(front);
    expect(at(board).z - 0.1).toBeGreaterThan(tower.south + tower.depth * 0.42);
  });

  it("draws nothing for an empty name", () => {
    expect(drawOne("").meshes.size).toBe(0);
  });
});

describe("UT-explore-sign-world: names on towers in the city (plan step 7)", () => {
  it("puts one sign on every tower of a named builder at the detail levels", () => {
    const plan = planCity(SAMPLE_PROJECTS, "chennai");
    const towers = plan.sites
      .filter((site) => site.project.builderName.trim() !== "")
      .reduce((sum, site) => sum + site.plan.towers.length, 0);
    expect(towers).toBeGreaterThan(0);
    const bag = makeKitbag(readPalette(null));
    const world = drawWorld(plan, bag, QUALITY.strong);
    const faces = [...world.builders.values()].reduce(
      (sum, group) => sum + (parts(group).get("sign-face")?.count ?? 0),
      0,
    );
    expect(faces).toBe(towers);
    const weak = drawWorld(plan, makeKitbag(readPalette(null)), QUALITY.weak);
    expect(parts(weak.root).has("sign-face")).toBe(false);
  });

  it("shows a guest no names: the made-up city draws no signs", () => {
    const plan = planCity(madeUpCity("chennai"), "chennai");
    expect(plan.sites.some((site) => site.plan.towers.length > 0)).toBe(true);
    const world = drawWorld(plan, makeKitbag(readPalette(null)), QUALITY.strong);
    expect(parts(world.root).has("sign-face")).toBe(false);
    expect(written).toEqual([]);
  });
});

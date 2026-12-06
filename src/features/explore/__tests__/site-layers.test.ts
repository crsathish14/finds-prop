import { InstancedMesh, Matrix4, type Box3, type MeshStandardMaterial } from "three";
import { describe, expect, it } from "vitest";
import { planCity } from "../plan/world";
import { QUALITY, type QualityLevel } from "../quality";
import { SAMPLE_CHENNAI, SAMPLE_PROJECTS } from "../sample";
import { STUB_HEIGHT } from "../scene/engine";
import { readPalette } from "../scene/colours";
import { makeKitbag } from "../scene/materials";
import {
  FLAT_PARTS,
  flatOffset,
  flatTop,
  LAYER_GAP,
  SITE_FLOOR_TOP,
  type FlatPart,
} from "../scene/site-layers";
import { drawWorld } from "../scene/world";

/** One drawn copy of a part: its name and the box it fills in the world. */
type Drawn = { name: string; flat: FlatPart | null; box: Box3; material: MeshStandardMaterial };

/** The flat-part name of a batch: the track's stadium shapes add "-middle" and "-end" to theirs. */
function flatOf(name: string): FlatPart | null {
  const base = name.replace(/-(middle|end)$/, "");
  return base in FLAT_PARTS ? (base as FlatPart) : null;
}

/** Every instanced copy of every builder's parts, in world space. */
function drawnParts(level: QualityLevel): Drawn[] {
  const projects = [...SAMPLE_PROJECTS, ...SAMPLE_CHENNAI];
  const world = drawWorld(
    planCity(projects, "chennai"),
    makeKitbag(readPalette(null)),
    QUALITY[level],
  );
  const parts: Drawn[] = [];
  for (const group of world.builders.values()) {
    for (const child of group.children) {
      if (!(child instanceof InstancedMesh)) continue;
      child.geometry.computeBoundingBox();
      const shape = child.geometry.boundingBox;
      if (!shape) continue;
      const matrix = new Matrix4();
      for (let index = 0; index < child.count; index += 1) {
        child.getMatrixAt(index, matrix);
        parts.push({
          name: child.name,
          flat: flatOf(child.name),
          box: shape.clone().applyMatrix4(matrix),
          material: child.material as MeshStandardMaterial,
        });
      }
    }
  }
  return parts;
}

/** The area two boxes share seen from above, in square metres. */
function sharedArea(first: Box3, second: Box3): number {
  const across = Math.min(first.max.x, second.max.x) - Math.max(first.min.x, second.min.x);
  const along = Math.min(first.max.z, second.max.z) - Math.max(first.min.z, second.min.z);
  return across > 0 && along > 0 ? across * along : 0;
}

describe("UT-explore-site-layers: the site's flat parts never share a plane (no flicker)", () => {
  it("gives every layer its own top, LAYER_GAP apart, and every part above the site's floor", () => {
    const tops = [...new Set(Object.values(FLAT_PARTS))].map(
      (layer) => SITE_FLOOR_TOP + layer * LAYER_GAP,
    );
    const sorted = [...tops].sort((first, second) => first - second);
    sorted.slice(1).forEach((top, index) => {
      expect(top - (sorted[index] ?? 0)).toBeCloseTo(LAYER_GAP, 9);
    });
    for (const part of Object.keys(FLAT_PARTS) as FlatPart[]) {
      if (part === "site-ground") expect(flatTop(part)).toBe(SITE_FLOOR_TOP);
      else expect(flatTop(part)).toBeGreaterThanOrEqual(SITE_FLOOR_TOP + LAYER_GAP - 1e-9);
    }
  });

  it("pulls higher layers further towards the camera, so the order holds when a builder sinks to stubs", () => {
    const parts = Object.keys(FLAT_PARTS) as FlatPart[];
    for (const lower of parts) {
      for (const upper of parts) {
        if (FLAT_PARTS[upper] <= FLAT_PARTS[lower]) continue;
        expect(flatOffset(upper).units).toBeLessThan(flatOffset(lower).units);
        expect(flatOffset(upper).factor).toBeLessThanOrEqual(flatOffset(lower).factor);
      }
    }
    // Squashed to a stub, the layers are only millimetres apart: the offset is what keeps them in order.
    expect(LAYER_GAP * STUB_HEIGHT).toBeLessThan(0.006);
  });

  it.each(["strong", "weak"] as const)(
    "draws every flat part at its layer's top with its layer's offset (%s)",
    (level) => {
      const flats = drawnParts(level).filter((part) => part.flat !== null);
      expect(flats.length).toBeGreaterThan(0);
      for (const part of flats) {
        if (!part.flat) continue;
        expect(part.box.min.y).toBeCloseTo(0, 6);
        expect(part.box.max.y).toBeCloseTo(flatTop(part.flat), 6);
        expect(part.material.polygonOffset).toBe(true);
        expect(part.material.polygonOffsetUnits).toBe(flatOffset(part.flat).units);
      }
    },
  );

  it("draws every flat kit part of the samples' sites at least once on the strong level", () => {
    const seen = new Set(drawnParts("strong").map((part) => part.flat));
    for (const part of Object.keys(FLAT_PARTS)) expect(seen, part).toContain(part);
  });

  it("lists every low flat part a kit draws on the ground in the layer table", () => {
    const strays = drawnParts("strong").filter(
      (part) => part.flat === null && part.box.min.y < 0.07 && part.box.max.y <= 0.2,
    );
    expect([...new Set(strays.map((part) => part.name))]).toEqual([]);
  });

  it("never lets two different flat parts overlap within the layer gap, on any sample site", () => {
    const flats = drawnParts("strong").filter((part) => part.flat !== null);
    const clashes: string[] = [];
    for (let first = 0; first < flats.length; first += 1) {
      for (let second = first + 1; second < flats.length; second += 1) {
        const one = flats[first];
        const other = flats[second];
        if (!one || !other || one.flat === other.flat) continue;
        // The instance matrices are 32-bit floats: allow for their rounding.
        if (Math.abs(one.box.max.y - other.box.max.y) >= LAYER_GAP - 1e-6) continue;
        if (sharedArea(one.box, other.box) > 0.01) clashes.push(`${one.name} / ${other.name}`);
      }
    }
    expect([...new Set(clashes)]).toEqual([]);
  });
});

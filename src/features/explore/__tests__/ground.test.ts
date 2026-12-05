import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { ribbon } from "../scene/ground";

/** The up part of each triangle's face direction (its winding): above zero faces the sky. */
function faceUps(points: { east: number; south: number }[]): number[] {
  const geometry = ribbon(points, 10, 0);
  const position = geometry.getAttribute("position");
  const index = geometry.getIndex();
  const ups: number[] = [];
  if (!index) return ups;
  const corner = (at: number) => new Vector3().fromBufferAttribute(position, index.getX(at));
  for (let at = 0; at < index.count; at += 3) {
    const first = corner(at);
    const across = corner(at + 1).sub(first);
    const along = corner(at + 2).sub(first);
    ups.push(across.cross(along).normalize().y);
  }
  return ups;
}

describe("UT-explore-ground: the flat ribbons of the ground (map fix, 5 Dec 2026)", () => {
  it.each([
    [
      "south",
      [
        { east: 0, south: 0 },
        { east: 0, south: 50 },
        { east: 5, south: 100 },
      ],
    ],
    [
      "north",
      [
        { east: 0, south: 0 },
        { east: 0, south: -50 },
      ],
    ],
    [
      "east",
      [
        { east: 0, south: 0 },
        { east: 40, south: 0 },
      ],
    ],
    [
      "west, bending",
      [
        { east: 0, south: 0 },
        { east: -40, south: 10 },
        { east: -80, south: -5 },
      ],
    ],
  ])("faces the sky (so it is drawn from above) for a line going %s", (_, points) => {
    const ups = faceUps(points);
    expect(ups.length).toBe((points.length - 1) * 2);
    for (const up of ups) expect(up).toBeGreaterThan(0.99);
  });

  it("lies flat at the height it is given", () => {
    const geometry = ribbon(
      [
        { east: 0, south: 0 },
        { east: 0, south: 20 },
      ],
      8,
      0,
    );
    geometry.computeBoundingBox();
    expect(geometry.boundingBox?.min.y).toBe(0);
    expect(geometry.boundingBox?.max.y).toBe(0);
    expect(geometry.boundingBox?.max.x).toBe(4);
  });
});

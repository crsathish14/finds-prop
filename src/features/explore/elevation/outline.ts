import type { ElevationOutline } from "./schema";

/**
 * The outline of a building described for the 3D view (ADR-237), as geometry. Pure, no three.js: the rules
 * (schema.ts) use it to check side numbers and bay widths, the building plan (plan/elevation.ts) to place the parts.
 *
 * A description measures from the front-left corner of the outline: `across` runs to the right along the front (the
 * gate side), `back` runs away from the front. The outline's sides are numbered from the front: side 1 starts at the
 * front-left corner and runs along the front to the right, then the numbers go on round the building, keeping it on
 * the left (front, right side, back, left side for a rectangle). A side's bays run from left to right as seen by
 * someone standing outside facing it, which is the same direction. A courtyard's inner walls are numbered after the
 * outer ones, also from the front, each seen from inside the court.
 */

/** A point of the outline in the description's measures: metres across from the left, metres back from the front. */
export type Spot = readonly [across: number, back: number];

export type OutlineSide = {
  /** 1, 2, 3...: the number a description uses. */
  number: number;
  /** 0 for the outer ring; 1 for a courtyard's inner walls. */
  ring: number;
  /** The side from its start to its end: two points, or more along a curved side. */
  points: Spot[];
  /** Its length along the points, in metres. */
  length: number;
};

export type OutlineGeometry = {
  /** The outer ring round the building (anticlockwise seen from above), then any courtyard (clockwise). */
  rings: Spot[][];
  sides: OutlineSide[];
  /** Convex pieces that together fill the outline exactly (anticlockwise), for drawing its body. */
  pieces: Spot[][];
  bounds: { minAcross: number; maxAcross: number; minBack: number; maxBack: number };
};

/** How many straight pieces a curved side is drawn with. */
export const CURVE_PIECES = 8;
/** The shortest side a free outline may have, in metres. */
export const SHORTEST_SIDE = 0.5;

const round = (value: number) => Math.round(value * 100) / 100;
export const metres = (value: number) => `${round(value)} m`;

/** The signed area of a ring: positive when it goes anticlockwise seen from above (across right, back up). */
export function signedArea(ring: readonly Spot[]): number {
  let total = 0;
  ring.forEach((point, index) => {
    const next = ring[(index + 1) % ring.length] ?? point;
    total += point[0] * next[1] - next[0] * point[1];
  });
  return total / 2;
}

/** The length of a polyline. */
export function polylineLength(points: readonly Spot[]): number {
  let total = 0;
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1] ?? points[0];
    const to = points[index] ?? from;
    if (from && to) total += Math.hypot(to[0] - from[0], to[1] - from[1]);
  }
  return total;
}

/** A side from `from` to `to`, bowed outwards by `bend` metres at its middle (inwards when negative). */
export function curvedSide(from: Spot, to: Spot, bend: number): Spot[] {
  if (bend === 0) return [from, to];
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
  // Outwards is to the right of the direction of travel round an anticlockwise ring.
  const outAcross = (to[1] - from[1]) / length;
  const outBack = -(to[0] - from[0]) / length;
  const points: Spot[] = [];
  for (let piece = 0; piece <= CURVE_PIECES; piece += 1) {
    const share = piece / CURVE_PIECES;
    const bow = bend * 4 * share * (1 - share);
    points.push([
      from[0] + (to[0] - from[0]) * share + outAcross * bow,
      from[1] + (to[1] - from[1]) * share + outBack * bow,
    ]);
  }
  return points;
}

type Rect = readonly [fromAcross: number, toAcross: number, fromBack: number, toBack: number];

const rectRing = ([left, right, front, back]: Rect): Spot[] => [
  [left, front],
  [right, front],
  [right, back],
  [left, back],
];

type Shaped = { rings: Spot[][]; pieces: (Rect | Spot[])[] };

/** An L: the full rectangle less one corner. */
function lRings(outline: Extract<ElevationOutline, { shape: "L" }>): Shaped {
  const wide = outline.width;
  const deep = outline.depth;
  const cutWide = outline.cutWidth;
  const cutDeep = outline.cutDepth;
  switch (outline.cut ?? "back-right") {
    case "back-right":
      return {
        rings: [
          [
            [0, 0],
            [wide, 0],
            [wide, deep - cutDeep],
            [wide - cutWide, deep - cutDeep],
            [wide - cutWide, deep],
            [0, deep],
          ],
        ],
        pieces: [
          [0, wide, 0, deep - cutDeep],
          [0, wide - cutWide, deep - cutDeep, deep],
        ],
      };
    case "back-left":
      return {
        rings: [
          [
            [0, 0],
            [wide, 0],
            [wide, deep],
            [cutWide, deep],
            [cutWide, deep - cutDeep],
            [0, deep - cutDeep],
          ],
        ],
        pieces: [
          [0, wide, 0, deep - cutDeep],
          [cutWide, wide, deep - cutDeep, deep],
        ],
      };
    case "front-right":
      return {
        rings: [
          [
            [0, 0],
            [wide - cutWide, 0],
            [wide - cutWide, cutDeep],
            [wide, cutDeep],
            [wide, deep],
            [0, deep],
          ],
        ],
        pieces: [
          [0, wide, cutDeep, deep],
          [0, wide - cutWide, 0, cutDeep],
        ],
      };
    case "front-left":
      return {
        rings: [
          [
            [cutWide, 0],
            [wide, 0],
            [wide, deep],
            [0, deep],
            [0, cutDeep],
            [cutWide, cutDeep],
          ],
        ],
        pieces: [
          [0, wide, cutDeep, deep],
          [cutWide, wide, 0, cutDeep],
        ],
      };
  }
}

/** A U: the rectangle with an opening cut into the middle of its back (or front). */
function uRings(outline: Extract<ElevationOutline, { shape: "U" }>): Shaped {
  const wide = outline.width;
  const deep = outline.depth;
  const cutDeep = outline.cutDepth;
  const left = (wide - outline.cutWidth) / 2;
  const right = left + outline.cutWidth;
  if ((outline.open ?? "back") === "back") {
    return {
      rings: [
        [
          [0, 0],
          [wide, 0],
          [wide, deep],
          [right, deep],
          [right, deep - cutDeep],
          [left, deep - cutDeep],
          [left, deep],
          [0, deep],
        ],
      ],
      pieces: [
        [0, wide, 0, deep - cutDeep],
        [0, left, deep - cutDeep, deep],
        [right, wide, deep - cutDeep, deep],
      ],
    };
  }
  return {
    rings: [
      [
        [0, 0],
        [left, 0],
        [left, cutDeep],
        [right, cutDeep],
        [right, 0],
        [wide, 0],
        [wide, deep],
        [0, deep],
      ],
    ],
    pieces: [
      [0, wide, cutDeep, deep],
      [0, left, 0, cutDeep],
      [right, wide, 0, cutDeep],
    ],
  };
}

/** A T: a bar the full width at the front (or back), and a stem in the middle running from it. */
function tRings(outline: Extract<ElevationOutline, { shape: "T" }>): Shaped {
  const wide = outline.width;
  const deep = outline.depth;
  const bar = outline.barDepth;
  const left = (wide - outline.stemWidth) / 2;
  const right = left + outline.stemWidth;
  if ((outline.bar ?? "front") === "front") {
    return {
      rings: [
        [
          [0, 0],
          [wide, 0],
          [wide, bar],
          [right, bar],
          [right, deep],
          [left, deep],
          [left, bar],
          [0, bar],
        ],
      ],
      pieces: [
        [0, wide, 0, bar],
        [left, right, bar, deep],
      ],
    };
  }
  return {
    rings: [
      [
        [left, 0],
        [right, 0],
        [right, deep - bar],
        [wide, deep - bar],
        [wide, deep],
        [0, deep],
        [0, deep - bar],
        [left, deep - bar],
      ],
    ],
    pieces: [
      [left, right, 0, deep - bar],
      [0, wide, deep - bar, deep],
    ],
  };
}

/** The rings and convex pieces of a shape from the list (not a free outline). */
function shapeRings(outline: Exclude<ElevationOutline, { shape: "points" }>): Shaped {
  const wide = outline.width;
  const deep = outline.depth;
  switch (outline.shape) {
    case "rectangle":
      return { rings: [rectRing([0, wide, 0, deep])], pieces: [[0, wide, 0, deep]] };
    case "L":
      return lRings(outline);
    case "U":
      return uRings(outline);
    case "T":
      return tRings(outline);
    case "courtyard": {
      const left = (wide - outline.courtWidth) / 2;
      const right = left + outline.courtWidth;
      const front = (deep - outline.courtDepth) / 2;
      const back = front + outline.courtDepth;
      return {
        rings: [
          rectRing([0, wide, 0, deep]),
          // The court's walls, clockwise: from its front-right corner along its front wall to the left.
          [
            [right, front],
            [left, front],
            [left, back],
            [right, back],
          ],
        ],
        pieces: [
          [0, wide, 0, front],
          [0, wide, back, deep],
          [0, left, front, back],
          [right, wide, front, back],
        ],
      };
    }
    case "cut-corners": {
      const cut = outline.cut;
      const ring: Spot[] = [
        [cut, 0],
        [wide - cut, 0],
        [wide, cut],
        [wide, deep - cut],
        [wide - cut, deep],
        [cut, deep],
        [0, deep - cut],
        [0, cut],
      ];
      return { rings: [ring], pieces: [ring] };
    }
  }
}

/** Is `point` inside the anticlockwise triangle (first, second, third), edges included? */
function inTriangle(point: Spot, first: Spot, second: Spot, third: Spot): boolean {
  const side = (from: Spot, to: Spot) =>
    (to[0] - from[0]) * (point[1] - from[1]) - (to[1] - from[1]) * (point[0] - from[0]);
  return (
    side(first, second) >= -1e-9 && side(second, third) >= -1e-9 && side(third, first) >= -1e-9
  );
}

/** Splits a simple anticlockwise ring into triangles (ear clipping). */
export function triangulate(ring: readonly Spot[]): Spot[][] {
  const left = [...ring];
  const triangles: Spot[][] = [];
  let guard = left.length * left.length + 10;
  while (left.length > 3 && guard > 0) {
    guard -= 1;
    let clipped = false;
    for (let index = 0; index < left.length; index += 1) {
      const before = left[(index + left.length - 1) % left.length];
      const here = left[index];
      const after = left[(index + 1) % left.length];
      if (!before || !here || !after) continue;
      const turn =
        (here[0] - before[0]) * (after[1] - before[1]) -
        (here[1] - before[1]) * (after[0] - before[0]);
      if (turn <= 1e-9) continue;
      const blocked = left.some(
        (other) =>
          other !== before &&
          other !== here &&
          other !== after &&
          inTriangle(other, before, here, after),
      );
      if (blocked) continue;
      triangles.push([before, here, after]);
      left.splice(index, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (left.length === 3) triangles.push(left);
  return triangles;
}

/** Do the segments (start, end) and (otherStart, otherEnd) cross (touching at an end does not count)? */
function crosses(start: Spot, end: Spot, otherStart: Spot, otherEnd: Spot): boolean {
  const turn = (from: Spot, to: Spot, point: Spot) =>
    (to[0] - from[0]) * (point[1] - from[1]) - (to[1] - from[1]) * (point[0] - from[0]);
  const one = turn(start, end, otherStart);
  const two = turn(start, end, otherEnd);
  const three = turn(otherStart, otherEnd, start);
  const four = turn(otherStart, otherEnd, end);
  return one * two < -1e-9 && three * four < -1e-9;
}

/** True when no two sides of the ring cross each other. */
export function isSimple(ring: readonly Spot[]): boolean {
  const count = ring.length;
  for (let first = 0; first < count; first += 1) {
    for (let second = first + 2; second < count; second += 1) {
      if (first === 0 && second === count - 1) continue;
      const start = ring[first];
      const end = ring[(first + 1) % count];
      const otherStart = ring[second];
      const otherEnd = ring[(second + 1) % count];
      if (start && end && otherStart && otherEnd && crosses(start, end, otherStart, otherEnd))
        return false;
    }
  }
  return true;
}

/** The free outline's corner points and the bend of the side that starts at each. */
function freeCorners(outline: Extract<ElevationOutline, { shape: "points" }>) {
  return outline.points.map((point) => ({
    spot: [point[0], point[1]] as Spot,
    bend: point[2] ?? 0,
  }));
}

/**
 * Plain-language problems with the outline's own sizes (a cut wider than the building, a free outline that crosses
 * itself or goes round the wrong way). Empty when the outline can be drawn.
 */
export function outlineProblems(outline: ElevationOutline): string[] {
  const problems: string[] = [];
  switch (outline.shape) {
    case "rectangle":
      break;
    case "L":
      if (outline.cutWidth > outline.width - 1)
        problems.push(
          `Outline: the L's cut (${metres(outline.cutWidth)} wide) must leave at least 1 m of the ${metres(outline.width)} width.`,
        );
      if (outline.cutDepth > outline.depth - 1)
        problems.push(
          `Outline: the L's cut (${metres(outline.cutDepth)} deep) must leave at least 1 m of the ${metres(outline.depth)} depth.`,
        );
      break;
    case "U":
      if (outline.cutWidth > outline.width - 2)
        problems.push(
          `Outline: the U's opening (${metres(outline.cutWidth)} wide) must leave at least 1 m for each arm of the ${metres(outline.width)} width.`,
        );
      if (outline.cutDepth > outline.depth - 1)
        problems.push(
          `Outline: the U's opening (${metres(outline.cutDepth)} deep) must leave at least 1 m of the ${metres(outline.depth)} depth.`,
        );
      break;
    case "T":
      if (outline.stemWidth > outline.width - 1)
        problems.push(
          `Outline: the T's stem (${metres(outline.stemWidth)} wide) must be at least 1 m narrower than its bar (${metres(outline.width)}).`,
        );
      if (outline.barDepth > outline.depth - 1)
        problems.push(
          `Outline: the T's bar (${metres(outline.barDepth)} deep) must leave at least 1 m of the ${metres(outline.depth)} depth for the stem.`,
        );
      break;
    case "courtyard":
      if (outline.courtWidth > outline.width - 4)
        problems.push(
          `Outline: the courtyard (${metres(outline.courtWidth)} wide) must leave at least 2 m of building each side of the ${metres(outline.width)} width.`,
        );
      if (outline.courtDepth > outline.depth - 4)
        problems.push(
          `Outline: the courtyard (${metres(outline.courtDepth)} deep) must leave at least 2 m of building front and back of the ${metres(outline.depth)} depth.`,
        );
      break;
    case "cut-corners":
      if (outline.cut * 2 > Math.min(outline.width, outline.depth) - 1)
        problems.push(
          `Outline: corners cut by ${metres(outline.cut)} leave too little of a ${metres(outline.width)} by ${metres(outline.depth)} outline (at most ${metres((Math.min(outline.width, outline.depth) - 1) / 2)}).`,
        );
      break;
    case "points": {
      const corners = freeCorners(outline);
      const ring = corners.map((corner) => corner.spot);
      corners.forEach((corner, index) => {
        const next = corners[(index + 1) % corners.length] ?? corner;
        const length = Math.hypot(next.spot[0] - corner.spot[0], next.spot[1] - corner.spot[1]);
        if (length < SHORTEST_SIDE)
          problems.push(
            `Outline: side ${index + 1} (from point ${index + 1}) is shorter than ${metres(SHORTEST_SIDE)}.`,
          );
        else if (Math.abs(corner.bend) > length / 4)
          problems.push(
            `Outline: side ${index + 1} bends by ${metres(corner.bend)}, more than a quarter of its ${metres(length)} length; curves must be gentle.`,
          );
      });
      if (problems.length > 0) break;
      if (signedArea(ring) <= 0) {
        problems.push(
          "Outline: the points go round the wrong way. Start at the front-left corner, go along the front to the right, then round the building.",
        );
        break;
      }
      if (!isSimple(outlineOf(outline).rings[0] ?? ring))
        problems.push(
          "Outline: the sides cross each other. Each side must only meet its neighbours.",
        );
      break;
    }
  }
  return problems;
}

/** The outline's rings, numbered sides and convex pieces. Assumes `outlineProblems` found nothing. */
export function outlineOf(outline: ElevationOutline): OutlineGeometry {
  let rings: Spot[][];
  let pieces: Spot[][];
  let sides: OutlineSide[];
  if (outline.shape === "points") {
    const corners = freeCorners(outline);
    const ring: Spot[] = [];
    sides = corners.map((corner, index) => {
      const next = corners[(index + 1) % corners.length] ?? corner;
      const points = curvedSide(corner.spot, next.spot, corner.bend);
      ring.push(...points.slice(0, -1));
      return { number: index + 1, ring: 0, points, length: polylineLength(points) };
    });
    rings = [ring];
    pieces = triangulate(ring);
  } else {
    const shaped = shapeRings(outline);
    rings = shaped.rings;
    pieces = shaped.pieces.map((piece) =>
      piece.length === 4 && typeof piece[0] === "number"
        ? rectRing(piece as Rect)
        : (piece as Spot[]),
    );
    sides = [];
    rings.forEach((ring, ringIndex) => {
      ring.forEach((point, index) => {
        const next = ring[(index + 1) % ring.length] ?? point;
        sides.push({
          number: sides.length + 1,
          ring: ringIndex,
          points: [point, next],
          length: Math.hypot(next[0] - point[0], next[1] - point[1]),
        });
      });
    });
  }
  const all = rings.flat();
  return {
    rings,
    sides,
    pieces,
    bounds: {
      minAcross: Math.min(...all.map((point) => point[0])),
      maxAcross: Math.max(...all.map((point) => point[0])),
      minBack: Math.min(...all.map((point) => point[1])),
      maxBack: Math.max(...all.map((point) => point[1])),
    },
  };
}

/** Is the point inside the convex anticlockwise piece (edges included)? */
export function inConvex(point: Spot, piece: readonly Spot[]): boolean {
  return piece.every((from, index) => {
    const to = piece[(index + 1) % piece.length] ?? from;
    return (
      (to[0] - from[0]) * (point[1] - from[1]) - (to[1] - from[1]) * (point[0] - from[0]) >= -1e-6
    );
  });
}

/**
 * Cuts a convex anticlockwise piece by a straight line, keeping the part where `along` (across or back) is below
 * (`keepBelow`) or above `value`. The result is convex again, or empty.
 */
export function clipPiece(
  piece: readonly Spot[],
  axis: 0 | 1,
  value: number,
  keepBelow: boolean,
): Spot[] {
  const inside = (point: Spot) => (keepBelow ? point[axis] <= value : point[axis] >= value);
  const result: Spot[] = [];
  piece.forEach((current, index) => {
    const next = piece[(index + 1) % piece.length] ?? current;
    const currentIn = inside(current);
    const nextIn = inside(next);
    if (currentIn) result.push(current);
    if (currentIn !== nextIn) {
      const share = (value - current[axis]) / (next[axis] - current[axis]);
      result.push([
        current[0] + (next[0] - current[0]) * share,
        current[1] + (next[1] - current[1]) * share,
      ]);
    }
  });
  return Math.abs(signedArea(result)) < 1e-6 ? [] : result;
}

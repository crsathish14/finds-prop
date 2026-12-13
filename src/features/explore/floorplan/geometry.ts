import { SAME_LINE } from "./parts";

/**
 * Plain geometry for floor layouts (ADR-247), in feet on the page: `across` grows to the right, `down` grows down the
 * page. Rectangles are axis-aligned and walls run along one axis, so everything here is intervals and boxes. No
 * framework; shared by the rules, the check picture and, later, the live floor's kits.
 */

/** A from–to pair along one axis, smaller number first. */
export type Span = readonly [number, number];

/** An axis-aligned rectangle on the page. */
export interface Box {
  across: Span;
  down: Span;
}

/** A point on the page: [across, down]. */
export type Point = readonly [number, number];

/** The axis a wall or an edge runs along. */
type Axis = "across" | "down";

/** A wall's line: the axis it runs along, where it sits on the other axis, and its span along its own axis. */
export interface Line {
  runs: Axis;
  /** Where the line sits on the other axis. */
  at: number;
  span: Span;
}

/** The sides of a rectangle, named as on the page. */
type EdgeName = "top" | "bottom" | "left" | "right";

export interface Edge extends Line {
  name: EdgeName;
}

/** A number in feet for a sentence: one decimal place, and no ".0". */
export function feet(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return `${Object.is(rounded, -0) ? "0" : String(rounded)} ft`;
}

/** Square feet for a sentence, rounded to a whole number. */
export function squareFeet(value: number): string {
  return `${String(Math.round(value))} sq ft`;
}

/** How long an interval is. */
export function lengthOf(span: Span): number {
  return span[1] - span[0];
}

/** How much two intervals share (0 or more). */
export function sharedLength(first: Span, second: Span): number {
  return Math.max(0, Math.min(first[1], second[1]) - Math.max(first[0], second[0]));
}

export function areaOf(box: Box): number {
  return lengthOf(box.across) * lengthOf(box.down);
}

export function centreOf(box: Box): Point {
  return [(box.across[0] + box.across[1]) / 2, (box.down[0] + box.down[1]) / 2];
}

/** The part two rectangles share, if it is more than a sliver (a shared edge is not an overlap). */
export function overlapOf(first: Box, second: Box): Box | null {
  const across: Span = [
    Math.max(first.across[0], second.across[0]),
    Math.min(first.across[1], second.across[1]),
  ];
  const down: Span = [
    Math.max(first.down[0], second.down[0]),
    Math.min(first.down[1], second.down[1]),
  ];
  if (lengthOf(across) <= SAME_LINE || lengthOf(down) <= SAME_LINE) return null;
  return { across, down };
}

/** Whether two rectangles touch along an edge (share a stretch of a side) or overlap. */
export function touches(first: Box, second: Box): boolean {
  const acrossShared = sharedLength(first.across, second.across);
  const downShared = sharedLength(first.down, second.down);
  const acrossMeet =
    Math.abs(first.across[1] - second.across[0]) <= SAME_LINE ||
    Math.abs(second.across[1] - first.across[0]) <= SAME_LINE;
  const downMeet =
    Math.abs(first.down[1] - second.down[0]) <= SAME_LINE ||
    Math.abs(second.down[1] - first.down[0]) <= SAME_LINE;
  return (
    overlapOf(first, second) !== null ||
    (acrossMeet && downShared > SAME_LINE) ||
    (downMeet && acrossShared > SAME_LINE)
  );
}

/** What is left of `box` once `cutter` is taken out: up to four rectangles. */
function subtract(box: Box, cutter: Box): Box[] {
  const shared = overlapOf(box, cutter);
  if (!shared) return [box];
  const pieces: Box[] = [];
  if (shared.down[0] > box.down[0])
    pieces.push({ across: box.across, down: [box.down[0], shared.down[0]] });
  if (shared.down[1] < box.down[1])
    pieces.push({ across: box.across, down: [shared.down[1], box.down[1]] });
  if (shared.across[0] > box.across[0])
    pieces.push({ across: [box.across[0], shared.across[0]], down: shared.down });
  if (shared.across[1] < box.across[1])
    pieces.push({ across: [shared.across[1], box.across[1]], down: shared.down });
  return pieces.filter((piece) => lengthOf(piece.across) > 0 && lengthOf(piece.down) > 0);
}

/** A rectangle made smaller by `margin` on every side (it never turns inside out). */
export function shrink(box: Box, margin: number): Box {
  const inset = (span: Span): Span => {
    const room = Math.min(margin, lengthOf(span) / 2);
    return [span[0] + room, span[1] - room];
  };
  return { across: inset(box.across), down: inset(box.down) };
}

/**
 * Whether the rectangles `area` cover `box`, with `holes` taken out of them. The box is first made a little smaller,
 * so a box that lies flush against an edge still counts as inside.
 */
export function covered(box: Box, area: readonly Box[], holes: readonly Box[] = []): boolean {
  let left = [shrink(box, SAME_LINE)];
  for (const part of area) left = left.flatMap((piece) => subtract(piece, part));
  const outside = left.filter((piece) => areaOf(piece) > SAME_LINE * SAME_LINE);
  if (outside.length > 0) return false;
  return holes.every((hole) => overlapOf(shrink(box, SAME_LINE), hole) === null);
}

/** Whether a point lies in one of the rectangles and in none of the holes. */
export function pointIn(point: Point, area: readonly Box[], holes: readonly Box[] = []): boolean {
  const inside = (box: Box) =>
    point[0] >= box.across[0] - SAME_LINE &&
    point[0] <= box.across[1] + SAME_LINE &&
    point[1] >= box.down[0] - SAME_LINE &&
    point[1] <= box.down[1] + SAME_LINE;
  const strictlyInside = (box: Box) =>
    point[0] > box.across[0] &&
    point[0] < box.across[1] &&
    point[1] > box.down[0] &&
    point[1] < box.down[1];
  return area.some(inside) && !holes.some(strictlyInside);
}

/** The four edges of a rectangle. */
export function edgesOf(box: Box): Edge[] {
  return [
    { name: "top", runs: "across", at: box.down[0], span: box.across },
    { name: "bottom", runs: "across", at: box.down[1], span: box.across },
    { name: "left", runs: "down", at: box.across[0], span: box.down },
    { name: "right", runs: "down", at: box.across[1], span: box.down },
  ];
}

/** A wall's ends, as written: from one point to another along one axis. */
export interface WallEnds {
  from: Point;
  to: Point;
}

/**
 * The line a wall runs along, or null when it is not straight along one axis (or has no length). Its openings are
 * measured from its `from` end, whichever way it was written.
 */
export function lineOf(wall: WallEnds): (Line & { length: number; reversed: boolean }) | null {
  const [fromAcross, fromDown] = wall.from;
  const [toAcross, toDown] = wall.to;
  if (Math.abs(fromDown - toDown) <= SAME_LINE / 10 && Math.abs(fromAcross - toAcross) > 0) {
    const reversed = toAcross < fromAcross;
    return {
      runs: "across",
      at: fromDown,
      span: reversed ? [toAcross, fromAcross] : [fromAcross, toAcross],
      length: Math.abs(toAcross - fromAcross),
      reversed,
    };
  }
  if (Math.abs(fromAcross - toAcross) <= SAME_LINE / 10 && Math.abs(fromDown - toDown) > 0) {
    const reversed = toDown < fromDown;
    return {
      runs: "down",
      at: fromAcross,
      span: reversed ? [toDown, fromDown] : [fromDown, toDown],
      length: Math.abs(toDown - fromDown),
      reversed,
    };
  }
  return null;
}

/** Where an opening sits along its wall's line, from the opening's distance from the wall's `from` end. */
export function openingSpan(
  line: Line & { length: number; reversed: boolean },
  at: number,
  width: number,
): Span {
  if (!line.reversed) return [line.span[0] + at, line.span[0] + at + width];
  return [line.span[1] - at - width, line.span[1] - at];
}

/** Whether a wall's line lies along an edge (same axis, same place, sharing more than a sliver). */
export function onEdge(line: Line, edge: Line): boolean {
  return (
    line.runs === edge.runs &&
    Math.abs(line.at - edge.at) <= SAME_LINE &&
    sharedLength(line.span, edge.span) > SAME_LINE
  );
}

/** The ground a wall covers: its line made as thick as the wall. */
export function bodyOf(line: Line, thickness: number): Box {
  const across: Span =
    line.runs === "across" ? line.span : [line.at - thickness / 2, line.at + thickness / 2];
  const down: Span =
    line.runs === "down" ? line.span : [line.at - thickness / 2, line.at + thickness / 2];
  return { across, down };
}

/** A box around a stretch of a line, reaching `depth` beyond each face of a wall `thickness` thick. */
export function besideLine(line: Line, span: Span, thickness: number, depth: number): Box {
  const reach = thickness / 2 + depth;
  const crossing: Span = [line.at - reach, line.at + reach];
  return line.runs === "across"
    ? { across: span, down: crossing }
    : { across: crossing, down: span };
}

/**
 * A printed room size: two lengths in feet and inches, such as `9'4.5" x 7'6"`, `10' x 12'`, `10'-6" X 11'0"` or
 * `9'4½" × 7'6"`. Answers the two lengths in feet, or null when the text is not a size.
 */
export function parseLabel(text: string): readonly [number, number] | null {
  const length = String.raw`(\d{1,3})\s*'\s*(?:-?\s*(\d{1,2}(?:\.\d+)?|\d{1,2}\s*½|½)\s*(?:"|''|”)?)?`;
  const pattern = new RegExp(String.raw`^\s*${length}\s*[x×X*]\s*${length}\s*$`);
  const found = pattern.exec(text.replace(/’|′/g, "'").replace(/″/g, '"'));
  if (!found) return null;
  const inches = (value: string | undefined) => {
    if (value === undefined) return 0;
    const half = value.includes("½");
    const whole = value.replace("½", "").trim();
    return (whole === "" ? 0 : Number(whole)) + (half ? 0.5 : 0);
  };
  const firstInches = inches(found[2]);
  const secondInches = inches(found[4]);
  if (firstInches >= 12 || secondInches >= 12) return null;
  return [Number(found[1]) + firstInches / 12, Number(found[3]) + secondInches / 12];
}

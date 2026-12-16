import { centreOf, lineOf, openingSpan, type Box, type Span } from "./geometry";
import { footprintOf, partsOf, roomDots } from "./layout";
import type { RoomKind } from "./parts";
import type { FloorLayout, FloorOpening } from "./schema";

/**
 * The check picture of a floor layout (ADR-251): a flat SVG plan drawn from the layout alone, for the owner to put
 * next to the builder's floor plan and spot mistakes. It shows the rooms (by kind) with their names, labels and ids,
 * the walls with their openings (doors brown, main doors red, glass doors blue, windows as thin blue lines, open sides
 * as gaps), the furniture as outlines, each flat's slot and the numbered dots.
 *
 * It is a working picture for the owner and the check command, not part of the site: its colours are SVG's own named
 * colours so the file opens on its own anywhere, without the site's colour tokens.
 */

/** Pixels per foot. */
const SCALE = 20;
/** Space round the plan, in feet. */
const MARGIN = 3;
/** Room for the title above the plan, in pixels. */
const HEADER = 72;

const ROOM_FILL: Record<RoomKind, string> = {
  living: "oldlace",
  bedroom: "lavender",
  kitchen: "lemonchiffon",
  toilet: "lightcyan",
  balcony: "honeydew",
  utility: "mistyrose",
  pooja: "seashell",
  study: "azure",
  common: "gainsboro",
  stairs: "lightgray",
  lift: "silver",
};

const OPENING_STROKE: Record<FloorOpening["kind"], string> = {
  door: "saddlebrown",
  "main-door": "crimson",
  "glass-door": "deepskyblue",
  window: "steelblue",
  ventilator: "steelblue",
  open: "darkgray",
};

/** Text made safe to sit inside SVG. */
function escape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const round = (value: number) => String(Math.round(value * 10) / 10);

/** The plan's extent in feet: every room and wall. */
function boundsOf(layout: FloorLayout): Box {
  const across: number[] = [];
  const down: number[] = [];
  for (const room of layout.rooms)
    for (const part of partsOf(room)) {
      across.push(...part.across);
      down.push(...part.down);
    }
  for (const wall of layout.walls) {
    across.push(wall.from[0], wall.to[0]);
    down.push(wall.from[1], wall.to[1]);
  }
  return {
    across: [Math.min(...across), Math.max(...across)],
    down: [Math.min(...down), Math.max(...down)],
  };
}

/** Draws a floor layout as an SVG plan: the whole SVG text. */
export function floorLayoutSvg(layout: FloorLayout): string {
  const bounds = boundsOf(layout);
  const width = (bounds.across[1] - bounds.across[0] + MARGIN * 2) * SCALE;
  const height = (bounds.down[1] - bounds.down[0] + MARGIN * 2) * SCALE + HEADER;
  const left = (across: number) => (across - bounds.across[0] + MARGIN) * SCALE;
  const top = (down: number) => (down - bounds.down[0] + MARGIN) * SCALE + HEADER;
  const rectangle = (box: Box, attributes: string) =>
    `<rect x="${round(left(box.across[0]))}" y="${round(top(box.down[0]))}" width="${round((box.across[1] - box.across[0]) * SCALE)}" height="${round((box.down[1] - box.down[0]) * SCALE)}" ${attributes}/>`;
  const words = (across: number, down: number, value: string, size: number, attributes = "") =>
    `<text x="${round(left(across))}" y="${round(top(down))}" font-size="${String(size)}" text-anchor="middle" ${attributes}>${escape(value)}</text>`;

  const rooms: string[] = [];
  const names: string[] = [];
  for (const room of layout.rooms) {
    for (const part of partsOf(room)) rooms.push(rectangle(part, `fill="${ROOM_FILL[room.kind]}"`));
    const [across, down] = centreOf({ across: room.across, down: room.down });
    names.push(words(across, down - 1.5, room.name, 13, 'font-weight="bold"'));
    if (room.label) names.push(words(across, down - 0.7, room.label, 11));
    names.push(words(across, down + 1.4, room.id, 9, 'fill="dimgray"'));
  }

  const flats: string[] = [];
  for (const flat of layout.flats) {
    const parts = layout.rooms.filter((room) => room.flat === flat.slot).flatMap(partsOf);
    if (parts.length === 0) continue;
    const across =
      (Math.min(...parts.map((part) => part.across[0])) +
        Math.max(...parts.map((part) => part.across[1]))) /
      2;
    const down =
      (Math.min(...parts.map((part) => part.down[0])) +
        Math.max(...parts.map((part) => part.down[1]))) /
      2;
    flats.push(words(across, down + 3.4, flat.slot, 48, 'fill="slategray" opacity="0.25"'));
  }

  const furniture = layout.furniture.map((item) =>
    rectangle(footprintOf(item), 'fill="none" stroke="darkgray" stroke-width="1"'),
  );

  const walls: string[] = [];
  const openings: string[] = [];
  for (const wall of layout.walls) {
    const line = lineOf(wall);
    if (!line) continue;
    const gaps = wall.openings
      .map((opening) => ({ opening, span: openingSpan(line, opening.at, opening.width) }))
      .sort((first, second) => first.span[0] - second.span[0]);
    const pieces: Span[] = [];
    let start = line.span[0];
    for (const gap of gaps) {
      if (gap.span[0] > start) pieces.push([start, gap.span[0]]);
      start = Math.max(start, gap.span[1]);
    }
    if (line.span[1] > start) pieces.push([start, line.span[1]]);
    const half = wall.thickness / 2;
    const across = (span: Span): Box =>
      line.runs === "across"
        ? { across: span, down: [line.at - half, line.at + half] }
        : { across: [line.at - half, line.at + half], down: span };
    const fill = wall.kind === "parapet" ? "darkgray" : "dimgray";
    for (const piece of pieces) walls.push(rectangle(across(piece), `fill="${fill}"`));
    for (const { opening, span } of gaps) {
      const [startAcross, startDown] =
        line.runs === "across" ? [span[0], line.at] : [line.at, span[0]];
      const [endAcross, endDown] = line.runs === "across" ? [span[1], line.at] : [line.at, span[1]];
      const thin = opening.kind === "window" || opening.kind === "ventilator";
      const dashes =
        opening.kind === "open" || opening.kind === "ventilator" ? ' stroke-dasharray="4 3"' : "";
      openings.push(
        `<line x1="${round(left(startAcross))}" y1="${round(top(startDown))}" x2="${round(left(endAcross))}" y2="${round(top(endDown))}" stroke="${OPENING_STROKE[opening.kind]}" stroke-width="${thin ? "2" : "4"}"${dashes}/>`,
      );
    }
  }

  const dots = roomDots(layout).map(
    (dot) =>
      `<circle cx="${round(left(dot.at[0]))}" cy="${round(top(dot.at[1]))}" r="9" fill="teal"/>${words(dot.at[0], dot.at[1] + 0.2, String(dot.number), 11, 'fill="white" font-weight="bold"')}`,
  );

  const floors = `floor${layout.floors.length === 1 ? "" : "s"} ${layout.floors.join(", ")}`;
  const title = `${layout.project} · ${floors} · top of the page: ${layout.pageUp}`;
  const flatList = layout.flats
    .map((flat) => `${flat.slot}: ${flat.type}, ${String(flat.area)} sq ft`)
    .join(" · ");
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${round(width)}" height="${round(height)}" viewBox="0 0 ${round(width)} ${round(height)}" font-family="sans-serif">`,
    `<title>${escape(title)}</title>`,
    `<rect width="100%" height="100%" fill="white"/>`,
    `<text x="16" y="24" font-size="16" font-weight="bold">${escape(title)}</text>`,
    `<text x="16" y="44" font-size="12">${escape(flatList)}</text>`,
    `<text x="16" y="62" font-size="11" fill="dimgray">${escape(`1 ft = ${String(SCALE)} px. Doors brown, main doors red, glass doors blue, windows thin blue, open sides dashed. Teal dots: room numbers.`)}</text>`,
    ...rooms,
    ...furniture,
    ...walls,
    ...openings,
    ...flats,
    ...names,
    ...dots,
    "</svg>",
    "",
  ].join("\n");
}

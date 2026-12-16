// The work of `npm run floor:check` (scripts/floor-check.mjs): checks a floor layout (ADR-251) with the SAME rules the
// admin box and the server will use (`checkFloorLayout`), and prints "OK" with each flat's room area against its stated
// area, or the problem list in plain words. With --svg it also draws the plan (`floorLayoutSvg`) for the owner to put
// next to the builder's floor plan. Text only: it never opens a browser or the site. The guide for writing a layout
// is docs/explore/floor-layout-guide.md.
import fs from "node:fs";
import { flatAreas, roomDots } from "../../src/features/explore/floorplan/layout.ts";
import { FLOOR_LAYOUT_LIMIT_BYTES } from "../../src/features/explore/floorplan/parts.ts";
import {
  checkFloorLayout,
  readFloorLayoutShape,
} from "../../src/features/explore/floorplan/schema.ts";
import { floorLayoutSvg } from "../../src/features/explore/floorplan/svg.ts";

const USAGE = [
  "Usage: npm run floor:check -- <file> [--svg out.svg]",
  "  <file>         a floor layout (JSON) in a file",
  "  --svg out.svg  also draw the plan as an SVG picture, to compare with the builder's floor plan",
].join("\n");

/** Exit codes: 0 the layout passes, 1 it has problems, 2 the command was used wrongly. */
export const EXIT = { ok: 0, problems: 1, usage: 2 };

/** Reads `<file> [--svg out.svg]`; `{ error }` when the arguments are wrong. */
export function parseFloorArgs(argv) {
  let file = null;
  let svg = null;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--help" || argument === "-h") return { help: true };
    if (argument === "--svg" || argument.startsWith("--svg=")) {
      const value = argument === "--svg" ? argv[(index += 1)] : argument.slice("--svg=".length);
      if (value === undefined || value === "" || value.startsWith("--"))
        return { error: "--svg needs the file to draw the plan to, such as plan.svg." };
      if (!value.toLowerCase().endsWith(".svg"))
        return { error: "--svg needs a file name ending in .svg." };
      svg = value;
      continue;
    }
    if (argument.startsWith("--")) return { error: `Unknown option ${argument}.` };
    if (file !== null) return { error: "Give one file." };
    file = argument;
  }
  if (file === null) return { error: "Give the file to check." };
  return { file, svg };
}

const percent = (share) => `${Math.round(share * 100)}%`;
const squareFeet = (value) => `${Math.round(value)} sq ft`;

/** The lines that follow OK: each flat's area, the counts, and the rooms no label checks. */
function layoutNotes(layout) {
  const notes = flatAreas(layout).map((flat) => {
    const line = `${flat.slot} (${flat.type}): rooms ${squareFeet(flat.rooms)} of the stated ${squareFeet(flat.stated)} (${percent(flat.rooms / flat.stated)}).`;
    return flat.note ? `${line} Area note: ${flat.note}.` : line;
  });
  const common = layout.rooms.filter((room) => room.flat === null).length;
  const perFlat = layout.flats
    .map(
      (flat) => `${layout.rooms.filter((room) => room.flat === flat.slot).length} in ${flat.slot}`,
    )
    .join(", ");
  notes.push(
    `Rooms: ${layout.rooms.length} (${perFlat}, ${common} common); ${layout.walls.length} walls; ${layout.furniture.length} pieces of furniture; ${roomDots(layout).length} numbered dots.`,
  );
  const unlabelled = layout.rooms
    .filter((room) => room.label === undefined || room.label.trim() === "")
    .map((room) => room.id);
  if (unlabelled.length > 0)
    notes.push(`Not size-checked (no printed label): ${unlabelled.join(", ")}.`);
  return notes;
}

/**
 * Checks the text of a layout and returns the exit code, the lines to print and, when the layout can be drawn, its
 * plan as SVG text (a layout with rule problems can still be drawn, to see where they are).
 */
export function checkFloorText(text) {
  const check = checkFloorLayout(text);
  if (!check.ok) {
    const count = check.problems.length;
    const shape = readFloorLayoutShape(text);
    return {
      code: EXIT.problems,
      lines: [
        `NOT OK: ${count} problem${count === 1 ? "" : "s"}.`,
        ...check.problems.map((problem) => `- ${problem}`),
      ],
      svg: shape ? floorLayoutSvg(shape) : null,
    };
  }
  const { layout } = check;
  const size = `${(check.bytes / 1024).toFixed(1)} KB of ${FLOOR_LAYOUT_LIMIT_BYTES / 1024} KB`;
  const floors = `floor${layout.floors.length === 1 ? "" : "s"} ${layout.floors.join(", ")}`;
  return {
    code: EXIT.ok,
    lines: [
      `OK (${size}; ${layout.project}, ${floors}; top of the page: ${layout.pageUp}).`,
      ...layoutNotes(layout),
    ],
    svg: floorLayoutSvg(layout),
  };
}

/** The whole command: arguments in, exit code and lines out (and the plan written when asked for). */
export function runFloorCheck(
  argv,
  readFile = (file) => fs.readFileSync(file, "utf8"),
  writeFile = (file, content) => fs.writeFileSync(file, content),
) {
  const parsed = parseFloorArgs(argv);
  if (parsed.help) return { code: EXIT.ok, lines: [USAGE] };
  if (parsed.error) return { code: EXIT.usage, lines: [parsed.error, USAGE] };
  let text;
  try {
    text = readFile(parsed.file);
  } catch {
    return { code: EXIT.usage, lines: [`Cannot read ${parsed.file}.`] };
  }
  const result = checkFloorText(text);
  const lines = [...result.lines];
  if (parsed.svg !== null) {
    if (result.svg === null) lines.push("No plan drawn: fix the problems with the fields first.");
    else {
      try {
        writeFile(parsed.svg, result.svg);
        lines.push(
          result.code === EXIT.ok
            ? `Plan drawn to ${parsed.svg}.`
            : `Plan drawn to ${parsed.svg}, problems and all.`,
        );
      } catch {
        return { code: EXIT.usage, lines: [...lines, `Cannot write ${parsed.svg}.`] };
      }
    }
  }
  return { code: result.code, lines };
}

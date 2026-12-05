// The work of `npm run elevation:check` (scripts/elevation-check.mjs): checks a building description for the 3D view
// (ADR-237) with the SAME rules as the admin box and the server (`checkElevation` in the schema), and prints "OK" or
// the problem list in plain words. Text only: it never opens a browser or the site. The guide for writing a
// description is docs/explore/elevation-guide.md.
import fs from "node:fs";
import { metres, outlineOf } from "../../src/features/explore/elevation/outline.ts";
import { BAY_TOLERANCE, checkElevation } from "../../src/features/explore/elevation/schema.ts";
import {
  ELEVATION_LIMIT_BYTES,
  ELEVATION_MAX_FLOORS,
} from "../../src/features/explore/elevation/parts.ts";

const USAGE = [
  "Usage: npm run elevation:check -- <file> [--floors N]",
  "  <file>      a building description (JSON) in a file",
  "  --floors N  the project's N of G + N; also checks floor numbers and wings against it",
].join("\n");

/** Exit codes: 0 the description passes, 1 it has problems, 2 the command was used wrongly. */
export const EXIT = { ok: 0, problems: 1, usage: 2 };

/** Reads `<file> [--floors N]`; `{ error }` when the arguments are wrong. */
export function parseElevationArgs(argv) {
  let file = null;
  let floors = null;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--help" || argument === "-h") return { help: true };
    if (argument === "--floors" || argument.startsWith("--floors=")) {
      const value =
        argument === "--floors" ? argv[(index += 1)] : argument.slice("--floors=".length);
      if (value === undefined || !/^\d+$/.test(value))
        return { error: "--floors needs a whole number: the project's N of G + N." };
      floors = Number(value);
      if (floors < 1 || floors > ELEVATION_MAX_FLOORS)
        return { error: `--floors must be from 1 to ${ELEVATION_MAX_FLOORS}.` };
      continue;
    }
    if (argument.startsWith("--")) return { error: `Unknown option ${argument}.` };
    if (file !== null) return { error: "Give one file." };
    file = argument;
  }
  if (file === null) return { error: "Give the file to check." };
  return { file, floors };
}

/**
 * Notes that are not mistakes but are worth a look: each described side's length (so the side numbers can be checked
 * against the picture) and rows of bays that stop short of their side (the rest of that side is drawn as plain wall).
 */
function elevationNotes(description) {
  const geometry = outlineOf(description.outline);
  const notes = [
    `Sides of the outline: ${geometry.sides.map((side) => `${side.number} = ${metres(side.length)}`).join(", ")}.`,
  ];
  for (const [key, side] of Object.entries(description.sides ?? {})) {
    const outlineSide = geometry.sides[Number(key) - 1];
    if (!outlineSide) continue;
    const rows = [
      [`Side ${key}`, side.bays],
      ...Object.entries(side.floors ?? {}).map(([floor, bays]) => [
        `Side ${key}, ${floor === "top" ? "top floor" : `floor ${floor}`}`,
        bays,
      ]),
    ];
    for (const [label, bays] of rows) {
      const total = bays.reduce((sum, bay) => sum + bay.width, 0);
      if (total < outlineSide.length - BAY_TOLERANCE)
        notes.push(
          `Note: ${label}: the bays add up to ${metres(total)} of the side's ${metres(outlineSide.length)}; the last ${metres(outlineSide.length - total)} is drawn as plain wall.`,
        );
    }
  }
  return notes;
}

/** Checks the text of a description and returns the exit code and the lines to print. */
export function checkElevationText(text, floors = null) {
  const clean = text.replace(/^﻿/, "");
  const check = checkElevation(clean, { floors });
  if (!check.ok) {
    const count = check.problems.length;
    return {
      code: EXIT.problems,
      lines: [
        `NOT OK: ${count} problem${count === 1 ? "" : "s"}.`,
        ...check.problems.map((problem) => `- ${problem}`),
      ],
    };
  }
  const size = `${(check.bytes / 1024).toFixed(1)} KB of ${ELEVATION_LIMIT_BYTES / 1024} KB`;
  const checked =
    floors === null
      ? "floors not checked: add --floors N with the project's G + N"
      : `checked for G + ${floors}`;
  return {
    code: EXIT.ok,
    lines: [`OK (${size}; ${checked}).`, ...elevationNotes(check.description)],
  };
}

/** The whole command: arguments in, exit code and lines out. */
export function runElevationCheck(argv, readFile = (file) => fs.readFileSync(file, "utf8")) {
  const parsed = parseElevationArgs(argv);
  if (parsed.help) return { code: EXIT.ok, lines: [USAGE] };
  if (parsed.error) return { code: EXIT.usage, lines: [parsed.error, USAGE] };
  let text;
  try {
    text = readFile(parsed.file);
  } catch {
    return { code: EXIT.usage, lines: [`Cannot read ${parsed.file}.`] };
  }
  return checkElevationText(text, parsed.floors);
}

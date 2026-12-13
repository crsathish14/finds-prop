import { z } from "zod";
import {
  COMPASS_DIRECTIONS,
  FACINGS,
  FLOOR_LAYOUT_LIMITS,
  FLOOR_LAYOUT_LIMIT_BYTES,
  FLOOR_LAYOUT_MAX_FLOOR,
  FLOOR_LAYOUT_REACH,
  FLOOR_LAYOUT_VERSION,
  FURNITURE_KINDS,
  OPENING_KINDS,
  ROOM_KINDS,
  WALL_KINDS,
} from "./parts";
import { layoutProblems } from "./rules";

/**
 * The rules of a floor layout (ADR-247): one JSON text per typical floor of a project, written by a Claude chat from
 * the builder's floor plan. It holds the floor's flats (by slot: F1, F2…), their rooms, the walls with their
 * openings, the furniture, and the lobby, stairs and lift. The same file drives the live 3D floor in /explore and the
 * Blender room pictures, so one check (`checkFloorLayout`) is used by the check command now and by the admin box and
 * the server later, with the same plain-language problems.
 *
 * Units are feet on the page: `across` grows to the right, `down` grows down the page. Strict: every object has a fixed
 * list of fields, kinds come from fixed lists, names and notes are short plain text with no links, and the whole text
 * is at most 64 KB. The geometry rules (doors fit their walls, rooms don't overlap, labels win…) are in `rules.ts`.
 */

const length = (least: number, most: number) => z.number().finite().min(least).max(most);
const coordinate = length(-FLOOR_LAYOUT_REACH, FLOOR_LAYOUT_REACH);
const point = z.tuple([coordinate, coordinate]);
const span = z.tuple([coordinate, coordinate]);

/** Letters of any script, digits, spaces and plain punctuation: no brackets that make code, no links. */
const PLAIN_TEXT = /^[\p{L}\p{M}\p{N} '".,;:&()/×½+%#?!–—’”“-]*$/u;
const LINK = /:\/\/|www\.|\.(?:com|in|net|org)\b/i;
const text = (most: number) =>
  z
    .string()
    .max(most)
    .regex(PLAIN_TEXT, {
      error: "may only hold letters, digits, spaces and plain punctuation",
    })
    .refine((value) => !LINK.test(value), { error: "may not hold a link" });
const note = text(200).optional();

const slot = z.string().regex(/^[A-Z][A-Z0-9]{0,5}$/, {
  error: "must be a capital letter and up to five more capitals or digits, such as F1 or S2",
});
const roomId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/, {
  error: "must be lower-case letters, digits and dashes, such as f2-kitchen",
});

const box = { across: span, down: span };

const opening = {
  /** How far the opening starts from the wall's `from` end, in feet. */
  at: length(0, FLOOR_LAYOUT_REACH * 2),
  width: length(0.5, 40),
  note,
};
const doorHeight = length(4, 20).optional();
const windowFields = { sill: length(0, 20), height: length(0.5, 20) };

const openingSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("door"), ...opening, height: doorHeight }),
  z.strictObject({ kind: z.literal("main-door"), ...opening, flat: slot, height: doorHeight }),
  z.strictObject({ kind: z.literal("open"), ...opening, height: doorHeight }),
  z.strictObject({ kind: z.literal("glass-door"), ...opening, height: doorHeight }),
  z.strictObject({ kind: z.literal("window"), ...opening, ...windowFields }),
  z.strictObject({ kind: z.literal("ventilator"), ...opening, ...windowFields }),
]);

const wallSchema = z.strictObject({
  from: point,
  to: point,
  thickness: length(0.1, 3),
  /** A full wall (the default) or a low parapet: a balcony edge or a stair railing. */
  kind: z.enum(WALL_KINDS).default("wall"),
  /** A parapet's height in feet; a full wall goes up to the ceiling. */
  height: length(1, 10).optional(),
  openings: z.array(openingSchema).max(FLOOR_LAYOUT_LIMITS.openingsPerWall).default([]),
  note,
});

const cameraSchema = z.strictObject({
  /** Where the camera stands. */
  at: point,
  /** The point it looks at, at the same height. */
  lookAt: point,
  /** Eye height in feet (left out: about 5 ft). */
  height: length(1, 9).optional(),
});

const roomSchema = z.strictObject({
  /** The flat's slot, or null for the lobby, stairs, lift and other common areas. */
  flat: slot.nullable(),
  id: roomId,
  name: text(40).min(1),
  /** The size printed on the plan, such as 9'4.5" x 7'6"; it describes the main rectangle. Left out: none printed. */
  label: text(30).optional(),
  kind: z.enum(ROOM_KINDS),
  /** The main rectangle, to the wall centre lines. */
  ...box,
  /** More rectangles of the same room (an L-shape): they touch the main one, and the label does not cover them. */
  extra: z.array(z.strictObject(box)).max(FLOOR_LAYOUT_LIMITS.extraParts).optional(),
  /** Rooms that sit inside this one's rectangle (a toilet in a bedroom corner): their ground is taken out of it. */
  cutouts: z.array(roomId).max(FLOOR_LAYOUT_LIMITS.cutouts).optional(),
  /** Where the room's numbered dot sits, if not the middle of the main rectangle. */
  dot: point.optional(),
  /** Eye-level views for the Blender pictures. Left out: the script picks a corner. */
  cameras: z.array(cameraSchema).max(FLOOR_LAYOUT_LIMITS.cameras).optional(),
  note,
});

const flatSchema = z.strictObject({
  slot,
  type: z.string().regex(/^(?:\d(?:\.5)? BHK|1 RK|Studio)$/, {
    error: "must be like 2 BHK, 2.5 BHK, 1 RK or Studio",
  }),
  /** The area the builder states, in square feet. */
  area: z.number().int().min(100).max(20000),
  /** Why the rooms add up to less than the stated area (for example, it is the saleable area). */
  areaNote: text(200).optional(),
  note,
});

const furnitureSchema = z.strictObject({
  kind: z.enum(FURNITURE_KINDS),
  /** The room it stands in. */
  room: roomId,
  /** Its middle. */
  at: point,
  /** Width and depth in feet, before it is turned. */
  size: z.tuple([length(0.2, 30), length(0.2, 30)]),
  /** Which way its front looks: 0 down the page, 90 right, 180 up, 270 left. */
  facing: z.literal(FACINGS),
  height: length(0.01, 20),
  note,
});

/** The layout's fields, checked one by one but not yet against each other. */
const floorLayoutShape = z.strictObject({
  version: z.literal(FLOOR_LAYOUT_VERSION),
  project: text(80).min(1),
  /** Where the layout was read from and anything worth knowing about it. */
  about: text(600).optional(),
  /** The floors this layout covers (0 is the ground floor, 1 the first floor above it). */
  floors: z
    .array(z.number().int().min(0).max(FLOOR_LAYOUT_MAX_FLOOR))
    .min(1)
    .max(FLOOR_LAYOUT_LIMITS.floors),
  ceilingHeight: length(7, 20).default(10),
  doorHeight: length(5, 12).default(7),
  /** The compass direction the top of the drawing points to. */
  pageUp: z.enum(COMPASS_DIRECTIONS),
  flats: z.array(flatSchema).min(1).max(FLOOR_LAYOUT_LIMITS.flats),
  rooms: z.array(roomSchema).min(1).max(FLOOR_LAYOUT_LIMITS.rooms),
  walls: z.array(wallSchema).min(1).max(FLOOR_LAYOUT_LIMITS.walls),
  furniture: z.array(furnitureSchema).max(FLOOR_LAYOUT_LIMITS.furniture).default([]),
});

/** The floor layout, checked with every rule: what the admin box will save and the live floor will draw. */
const floorLayoutSchema = floorLayoutShape.superRefine(
  (layout, context) => {
    for (const message of layoutProblems(layout)) context.addIssue({ code: "custom", message });
  },
  // Only on a layout whose every field passed: zod would otherwise run it after a field that failed a format check.
  { when: (payload) => payload.issues.length === 0 },
);

export type FloorLayout = z.output<typeof floorLayoutShape>;
export type FloorLayoutInput = z.input<typeof floorLayoutShape>;

export type FloorRoom = FloorLayout["rooms"][number];
export type FloorWall = FloorLayout["walls"][number];
export type FloorOpening = FloorWall["openings"][number];
export type FloorFurniture = FloorLayout["furniture"][number];

export type FloorLayoutCheck =
  { ok: true; layout: FloorLayout; bytes: number } | { ok: false; problems: string[] };

/** At most this many problems are listed; fixing those usually clears the rest. */
const MOST_PROBLEMS = 30;

/** The value at a path of the input, for messages that name what was written. */
function valueAt(input: unknown, path: readonly PropertyKey[]): unknown {
  let current = input;
  for (const key of path) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<PropertyKey, unknown>)[key];
  }
  return current;
}

/** “f2-kitchen” when the thing at the path has a readable name of its own. */
function nameAt(input: unknown, path: readonly PropertyKey[], field: string): string {
  const value = valueAt(input, [...path, field]);
  return typeof value === "string" && value.length > 0 && value.length <= 40 ? ` (“${value}”)` : "";
}

const SECTIONS: Record<string, string> = {
  flats: "Flat",
  rooms: "Room",
  walls: "Wall",
  furniture: "Furniture",
};

/** Where in the layout a path points, in words ("Wall 4, opening 2"), and the field it names, if any. */
export function placeOf(
  path: readonly PropertyKey[],
  input: unknown = undefined,
): { where: string; field: string | null } {
  const parts: string[] = [];
  let index = 0;
  const first = path[0];
  const second = path[1];
  if (typeof first === "string" && SECTIONS[first] && typeof second === "number") {
    const own =
      first === "flats" ? "slot" : first === "rooms" ? "id" : first === "furniture" ? "kind" : "";
    parts.push(
      `${SECTIONS[first]} ${String(second + 1)}${own ? nameAt(input, path.slice(0, 2), own) : ""}`,
    );
    index = 2;
    const third = path[2];
    const fourth = path[3];
    const nested: Record<string, string> = {
      openings: "opening",
      extra: "extra part",
      cameras: "camera",
    };
    if (typeof third === "string" && nested[third] && typeof fourth === "number") {
      parts.push(`${nested[third]} ${String(fourth + 1)}`);
      index = 4;
    }
  }
  const rest = path.slice(index).filter((key): key is string => typeof key === "string");
  return { where: parts.join(", "), field: rest.length > 0 ? rest.join(".") : null };
}

const TYPE_WORDS: Record<string, string> = {
  number: "a number",
  boolean: "true or false",
  string: "a word in quotes",
  object: "a { … } group",
  array: "a [ … ] list",
  tuple: "a [ … ] list",
};

/** Turns one zod issue into a plain-language problem. */
function describe(issue: z.core.$ZodIssue, input: unknown): string {
  if (issue.code === "custom" && issue.path.length === 0) return issue.message;
  const { where, field } = placeOf(issue.path, input);
  const named = field ? `“${field}”` : "this";
  const prefix = (sentence: string) =>
    where ? `${where}: ${sentence}` : `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}`;
  switch (issue.code) {
    case "invalid_type": {
      const value = valueAt(input, issue.path);
      if (value === undefined) return prefix(`${named} is missing.`);
      if (field === "flat" && issue.expected === "string")
        return prefix(`“flat” must be a slot in quotes, such as "F1", or null for a common area.`);
      return prefix(`${named} must be ${TYPE_WORDS[issue.expected] ?? issue.expected}.`);
    }
    case "too_small":
      if (issue.origin === "array")
        return prefix(`${named} needs at least ${String(issue.minimum)} item(s).`);
      if (issue.origin === "string") return prefix(`${named} may not be empty.`);
      return prefix(`${named} must be at least ${String(issue.minimum)}.`);
    case "too_big":
      if (issue.origin === "array")
        return prefix(`${named} can have at most ${String(issue.maximum)} item(s).`);
      if (issue.origin === "string")
        return prefix(`${named} can be at most ${String(issue.maximum)} characters long.`);
      return prefix(`${named} must be at most ${String(issue.maximum)}.`);
    case "invalid_value": {
      const value = valueAt(input, issue.path);
      if (value === undefined && field !== "version") return prefix(`${named} is missing.`);
      if (field === "version")
        return `The version must be ${String(FLOOR_LAYOUT_VERSION)} (the only version so far).`;
      return prefix(
        `“${String(value)}” is not allowed for ${named}. Use one of: ${issue.values.map(String).join(", ")}.`,
      );
    }
    case "invalid_format":
    case "custom":
      return prefix(`${named} ${issue.message}.`);
    case "unrecognized_keys":
      return prefix(
        issue.keys.length === 1
          ? `“${issue.keys[0] ?? ""}” is not a known field.`
          : `${issue.keys.map((key) => `“${key}”`).join(", ")} are not known fields.`,
      );
    case "invalid_union": {
      // Only an opening is a union, told apart by its "kind".
      const atKind = issue.path.at(-1) === "kind";
      const objectPath = atKind ? issue.path.slice(0, -1) : issue.path;
      const value = valueAt(input, [...objectPath, "kind"]);
      const say = (sentence: string) => {
        const shortWhere = placeOf(objectPath, input).where;
        return shortWhere ? `${shortWhere}: ${sentence}` : sentence;
      };
      if (value === undefined)
        return say(`“kind” is missing. Use one of: ${OPENING_KINDS.join(", ")}.`);
      return say(`unknown kind “${String(value)}”. Known kinds: ${OPENING_KINDS.join(", ")}.`);
    }
    default:
      return prefix(issue.message);
  }
}

/** The size of a text in bytes, as it is stored. */
function bytesOf(value: string): number {
  return new TextEncoder().encode(value).length;
}

function tooBig(bytes: number): string {
  return `The layout is ${(bytes / 1024).toFixed(1)} KB; the most is ${String(FLOOR_LAYOUT_LIMIT_BYTES / 1024)} KB. Leave out small furniture, or split the floor into two layouts.`;
}

/** Reads the pasted text (or a value already read from JSON) and checks its size: the value, or the problem. */
function readInput(input: unknown): { value: unknown; bytes: number } | { problem: string } {
  let value = input;
  let source: string;
  if (typeof input === "string") {
    source = input.replace(/^﻿/, "");
    if (bytesOf(source) > FLOOR_LAYOUT_LIMIT_BYTES) return { problem: tooBig(bytesOf(source)) };
    try {
      value = JSON.parse(source) as unknown;
    } catch {
      return {
        problem:
          "The text is not valid JSON. Check for a missing comma, quote or bracket, or a comma after the last item.",
      };
    }
  } else {
    try {
      source = JSON.stringify(input) ?? "";
    } catch {
      return { problem: "The layout must be plain JSON data." };
    }
  }
  const bytes = bytesOf(source);
  if (bytes > FLOOR_LAYOUT_LIMIT_BYTES) return { problem: tooBig(bytes) };
  return { value, bytes };
}

/**
 * Checks a floor layout: the pasted text, or the value already read from JSON. Answers the layout (with its defaults
 * filled in) or the problems in plain words, each saying where ("Wall 4, opening 2: …", "Room “f2-kitchen” …").
 */
export function checkFloorLayout(input: unknown): FloorLayoutCheck {
  const read = readInput(input);
  if ("problem" in read) return { ok: false, problems: [read.problem] };
  const parsed = floorLayoutSchema.safeParse(read.value);
  if (!parsed.success) {
    const problems = [...new Set(parsed.error.issues.map((issue) => describe(issue, read.value)))];
    return { ok: false, problems: problems.slice(0, MOST_PROBLEMS) };
  }
  return { ok: true, layout: parsed.data, bytes: read.bytes };
}

/**
 * The layout read field by field, before the geometry rules: enough to draw the check picture of a layout that still
 * has problems, so the owner can see where they are. Null when the fields themselves are wrong.
 */
export function readFloorLayoutShape(input: unknown): FloorLayout | null {
  const read = readInput(input);
  if ("problem" in read) return null;
  const parsed = floorLayoutShape.safeParse(read.value);
  return parsed.success ? parsed.data : null;
}

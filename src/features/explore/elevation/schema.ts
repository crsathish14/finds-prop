import { z } from "zod";
import { metres, outlineOf, outlineProblems } from "./outline";
import {
  BAY_PARTS,
  BOARD_DIRECTIONS,
  ELEVATION_COLOURS,
  ELEVATION_LIMIT_BYTES,
  ELEVATION_MAX_FLOORS,
  ELEVATION_VERSION,
  GATES,
  INSET_WINDOWS,
  L_CUTS,
  OUTLINE_SHAPES,
  PARAPETS,
  RAILINGS,
  SCREEN_PATTERNS,
  T_BARS,
  U_OPENINGS,
  WINDOW_SIZES,
} from "./parts";

/**
 * The rules of a building description for the 3D view (ADR-237): one short JSON text per project that says what its
 * building looks like, using only the shared parts the app can draw. A Claude chat writes it from the builder's
 * elevation picture; the admin pastes it into the project. This one file is used by the admin box, the server and the
 * check command, so all three accept and refuse exactly the same descriptions, with the same plain-language messages.
 *
 * Strict: every object has a fixed list of fields, every text value comes from a fixed list (so a description holds
 * no code, no links and no picture addresses), numbers are sizes in metres within limits, and the whole text is at
 * most 16 KB. The building's height is not in it: it comes from the project's own floors (G + N).
 */

const size = (least: number, most: number) => z.number().finite().min(least).max(most);
const colour = z.enum(ELEVATION_COLOURS);
const yes = z.boolean();
const floorNumber = z.number().int().min(1).max(ELEVATION_MAX_FLOORS);
/** Floors a bay is on: floor numbers (1 is the first floor above the ground floor) or "top". */
const floorList = z
  .array(z.union([floorNumber, z.literal("top")]))
  .min(1)
  .max(ELEVATION_MAX_FLOORS);

const bayCommon = {
  /** The bay's width along the side, in metres. */
  width: size(0.3, 120),
  /** Only on these floors; on the others the bay is plain wall. Left out: every floor. */
  floors: floorList.optional(),
  /** The wall colour behind the part (for a band or a screen: its own colour). */
  colour: colour.optional(),
};
const windowSize = z.enum(WINDOW_SIZES);
const railing = z.enum(RAILINGS);
const pattern = z.enum(SCREEN_PATTERNS);

const baySchema = z.discriminatedUnion("part", [
  z.strictObject({ part: z.literal("wall"), ...bayCommon }),
  z.strictObject({ part: z.literal("band"), ...bayCommon, sticksOut: size(0, 1).optional() }),
  z.strictObject({
    part: z.literal("boards"),
    ...bayCommon,
    material: colour.optional(),
    direction: z.enum(BOARD_DIRECTIONS).optional(),
    window: z.enum(INSET_WINDOWS).optional(),
    wallLights: yes.optional(),
  }),
  z.strictObject({
    part: z.literal("window"),
    ...bayCommon,
    frame: colour.optional(),
    sunshade: yes.optional(),
    size: windowSize.optional(),
    wallLights: yes.optional(),
  }),
  z.strictObject({
    part: z.literal("window-row"),
    ...bayCommon,
    every: size(1.2, 12).optional(),
    frame: colour.optional(),
    sunshade: yes.optional(),
    size: windowSize.optional(),
  }),
  z.strictObject({
    part: z.literal("balcony"),
    ...bayCommon,
    sticksOut: size(0, 3).optional(),
    railing: railing.optional(),
  }),
  z.strictObject({
    part: z.literal("balcony-frame"),
    ...bayCommon,
    sticksOut: size(0.6, 3).optional(),
    railing: railing.optional(),
    screen: pattern.optional(),
    frameColour: colour.optional(),
    screenColour: colour.optional(),
  }),
  z.strictObject({
    part: z.literal("box"),
    ...bayCommon,
    material: colour.optional(),
    sticksOut: size(0.3, 3).optional(),
    window: z.enum(INSET_WINDOWS).optional(),
  }),
  z.strictObject({ part: z.literal("screen"), ...bayCommon, pattern }),
]);

const bayRow = z.array(baySchema).min(1).max(40);

const sideSchema = z.strictObject({
  /** The bays from left to right; together they cover every floor. */
  bays: bayRow,
  /** Rows for particular floors ("3", "top"), each replacing the bays on that floor. */
  floors: z.record(z.string(), bayRow).optional(),
});

const outlineSize = size(3, 120);
const point = z.union([
  z.tuple([size(-200, 200), size(-200, 200)]),
  z.tuple([size(-200, 200), size(-200, 200), size(-50, 50)]),
]);

const outlineSchema = z.discriminatedUnion("shape", [
  z.strictObject({ shape: z.literal("rectangle"), width: outlineSize, depth: outlineSize }),
  z.strictObject({
    shape: z.literal("L"),
    width: outlineSize,
    depth: outlineSize,
    cutWidth: size(1, 119),
    cutDepth: size(1, 119),
    cut: z.enum(L_CUTS).optional(),
  }),
  z.strictObject({
    shape: z.literal("U"),
    width: outlineSize,
    depth: outlineSize,
    cutWidth: size(1, 118),
    cutDepth: size(1, 119),
    open: z.enum(U_OPENINGS).optional(),
  }),
  z.strictObject({
    shape: z.literal("T"),
    width: outlineSize,
    depth: outlineSize,
    stemWidth: size(1, 119),
    barDepth: size(1, 119),
    bar: z.enum(T_BARS).optional(),
  }),
  z.strictObject({
    shape: z.literal("courtyard"),
    width: outlineSize,
    depth: outlineSize,
    courtWidth: size(1, 116),
    courtDepth: size(1, 116),
  }),
  z.strictObject({
    shape: z.literal("cut-corners"),
    width: outlineSize,
    depth: outlineSize,
    cut: size(0.5, 59),
  }),
  z.strictObject({ shape: z.literal("points"), points: z.array(point).min(3).max(24) }),
]);

const wingSchema = z.strictObject({
  /** From and to, in metres across from the outline's left. */
  across: z.tuple([size(-200, 200), size(-200, 200)]),
  /** From and to, in metres back from the outline's front. */
  back: z.tuple([size(-200, 200), size(-200, 200)]),
  /** How many floors lower than the building this part of the outline stops. */
  floorsLower: floorNumber,
});

/** How close bays must add up to a side's length (a little over is fitted; more is a mistake). */
export const BAY_TOLERANCE = 0.25;

const baseSchema = z.strictObject({
  version: z.literal(ELEVATION_VERSION),
  outline: outlineSchema,
  wings: z.array(wingSchema).max(8).optional(),
  ground: z
    .strictObject({ stilt: yes.optional(), parking: yes.optional(), lobby: yes.optional() })
    .optional(),
  sides: z.record(z.string(), sideSchema).optional(),
  top: z
    .strictObject({
      parapet: z.enum(PARAPETS).optional(),
      terrace: z.strictObject({ planters: yes.optional() }).optional(),
      headRoom: yes.optional(),
    })
    .optional(),
  compound: z.strictObject({ wall: yes.optional(), gate: z.enum(GATES).optional() }).optional(),
  colours: z
    .strictObject({
      body: colour.optional(),
      trim: colour.optional(),
      accent: colour.optional(),
      wood: colour.optional(),
    })
    .optional(),
});

/** The rows of a side: its own bays, then each floor's row, with where each is in the description. */
function rowsOf(side: z.infer<typeof sideSchema>, key: string) {
  return [
    { label: `Side ${key}`, path: ["sides", key, "bays"], bays: side.bays, floorRow: false },
    ...Object.entries(side.floors ?? {}).map(([floor, bays]) => ({
      label: `Side ${key}, ${floor === "top" ? "top floor" : `floor ${floor}`}`,
      path: ["sides", key, "floors", floor],
      bays,
      floorRow: true,
    })),
  ];
}

/** The building description, checked: what the admin box saves and the 3D view draws. */
export const elevationSchema = baseSchema.superRefine((description, context) => {
  const problems = outlineProblems(description.outline);
  for (const message of problems) context.addIssue({ code: "custom", message, path: ["outline"] });
  if (problems.length > 0) return;
  const geometry = outlineOf(description.outline);
  const count = geometry.sides.length;
  for (const [key, side] of Object.entries(description.sides ?? {})) {
    const number = /^\d+$/.test(key) ? Number(key) : Number.NaN;
    const outlineSide = geometry.sides[number - 1];
    if (!outlineSide) {
      context.addIssue({
        code: "custom",
        path: ["sides", key],
        message: Number.isNaN(number)
          ? `Sides: “${key}” is not a side number. Sides are numbered 1, 2, 3… from the front.`
          : `Side ${key}: this outline has ${count} sides, numbered 1 to ${count}.`,
      });
      continue;
    }
    for (const floor of Object.keys(side.floors ?? {})) {
      const value = Number(floor);
      if (floor !== "top" && !(/^\d+$/.test(floor) && value >= 1 && value <= ELEVATION_MAX_FLOORS))
        context.addIssue({
          code: "custom",
          path: ["sides", key, "floors", floor],
          message: `Side ${key}: “${floor}” is not a floor. Use a floor number (1 is the first floor above the ground floor) or "top".`,
        });
    }
    for (const row of rowsOf(side, key)) {
      const total = row.bays.reduce((sum, bay) => sum + bay.width, 0);
      if (total > outlineSide.length + BAY_TOLERANCE)
        context.addIssue({
          code: "custom",
          path: row.path,
          message: `${row.label}: the bays add up to ${metres(total)} but the side is ${metres(outlineSide.length)} long.`,
        });
      if (row.floorRow)
        row.bays.forEach((bay, index) => {
          if (bay.floors)
            context.addIssue({
              code: "custom",
              path: [...row.path, index, "floors"],
              message: `${row.label}, bay ${index + 1}: “floors” is not used inside a floor's own row.`,
            });
        });
    }
  }
  const { bounds } = geometry;
  (description.wings ?? []).forEach((wing, index) => {
    const label = `Wing ${index + 1}`;
    if (wing.across[0] >= wing.across[1] || wing.back[0] >= wing.back[1])
      context.addIssue({
        code: "custom",
        path: ["wings", index],
        message: `${label}: “across” and “back” each go from the smaller number to the larger.`,
      });
    else if (
      wing.across[0] < bounds.minAcross - 0.01 ||
      wing.across[1] > bounds.maxAcross + 0.01 ||
      wing.back[0] < bounds.minBack - 0.01 ||
      wing.back[1] > bounds.maxBack + 0.01
    )
      context.addIssue({
        code: "custom",
        path: ["wings", index],
        message: `${label}: it reaches outside the outline (across ${metres(bounds.minAcross)} to ${metres(bounds.maxAcross)}, back ${metres(bounds.minBack)} to ${metres(bounds.maxBack)}).`,
      });
  });
});

export type ElevationDescription = z.infer<typeof elevationSchema>;
export type ElevationOutline = z.infer<typeof outlineSchema>;
export type ElevationBay = z.infer<typeof baySchema>;
export type ElevationSide = z.infer<typeof sideSchema>;
export type ElevationWing = z.infer<typeof wingSchema>;

export type ElevationCheck =
  | { ok: true; description: ElevationDescription; bytes: number }
  | { ok: false; problems: string[] };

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

const FIELD_SECTIONS: Record<string, string> = {
  outline: "Outline",
  ground: "Ground",
  top: "Top",
  compound: "Compound",
  colours: "Colours",
};

/** Where in the description a path points, in words ("Side 1, bay 2"), and the field it names, if any. */
export function placeOf(path: readonly PropertyKey[]): { where: string; field: string | null } {
  const parts: string[] = [];
  let index = 0;
  const at = (offset: number) => path[index + offset];
  const first = at(0);
  if (first === "sides" && at(1) !== undefined) {
    parts.push(`Side ${String(at(1))}`);
    index = 2;
    if (at(0) === "bays" && typeof at(1) === "number") {
      parts.push(`bay ${Number(at(1)) + 1}`);
      index += 2;
    } else if (at(0) === "floors" && at(1) !== undefined) {
      parts.push(at(1) === "top" ? "top floor" : `floor ${String(at(1))}`);
      index += 2;
      if (typeof at(0) === "number") {
        parts.push(`bay ${Number(at(0)) + 1}`);
        index += 1;
      }
    }
  } else if (first === "wings" && typeof at(1) === "number") {
    parts.push(`Wing ${Number(at(1)) + 1}`);
    index = 2;
  } else if (first === "outline" && at(1) === "points" && typeof at(2) === "number") {
    parts.push(`Outline, point ${Number(at(2)) + 1}`);
    index = 3;
  } else if (typeof first === "string" && FIELD_SECTIONS[first]) {
    parts.push(FIELD_SECTIONS[first]);
    index = 1;
    if (first === "top" && at(0) === "terrace") {
      parts.push("terrace");
      index += 1;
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
};

/** Turns one zod issue into a plain-language problem. */
function describe(issue: z.core.$ZodIssue, input: unknown): string {
  if (issue.code === "custom") return issue.message;
  const { where, field } = placeOf(issue.path);
  const named = field ? `“${field}”` : "this";
  const prefix = (text: string) =>
    where ? `${where}: ${text}` : `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
  const unit = (value: number) =>
    /width|depth|cut|stem|bar|sticksOut|every|court/i.test(field ?? "")
      ? metres(value)
      : String(value);
  switch (issue.code) {
    case "invalid_type": {
      const value = valueAt(input, issue.path);
      if (value === undefined) return prefix(`${named} is missing.`);
      return prefix(`${named} must be ${TYPE_WORDS[issue.expected] ?? issue.expected}.`);
    }
    case "too_small":
      if (issue.origin === "array")
        return prefix(`${named} needs at least ${String(issue.minimum)} item(s).`);
      return prefix(`${named} must be at least ${unit(Number(issue.minimum))}.`);
    case "too_big":
      if (issue.origin === "array")
        return prefix(`${named} can have at most ${String(issue.maximum)} item(s).`);
      return prefix(`${named} must be at most ${unit(Number(issue.maximum))}.`);
    case "invalid_value": {
      const value = valueAt(input, issue.path);
      if (field === "version")
        return `The version must be ${String(ELEVATION_VERSION)} (the only version so far).`;
      return prefix(
        `“${String(value)}” is not allowed for ${named}. Use one of: ${issue.values.map(String).join(", ")}.`,
      );
    }
    case "unrecognized_keys":
      return prefix(
        issue.keys.length === 1
          ? `“${issue.keys[0] ?? ""}” is not a known field.`
          : `${issue.keys.map((key) => `“${key}”`).join(", ")} are not known fields.`,
      );
    case "invalid_union": {
      // A discriminated union names its key ("part" or "shape") at the end of the path.
      const last = issue.path.at(-1);
      const key = last === "shape" || issue.path.at(-1) === "outline" ? "shape" : "part";
      const value =
        last === key
          ? valueAt(input, issue.path)
          : (valueAt(input, [...issue.path, key]) as unknown);
      const known = key === "shape" ? OUTLINE_SHAPES : BAY_PARTS;
      const shortWhere = placeOf(last === key ? issue.path.slice(0, -1) : issue.path).where;
      const say = (text: string) => (shortWhere ? `${shortWhere}: ${text}` : text);
      if (value === undefined) return say(`“${key}” is missing. Use one of: ${known.join(", ")}.`);
      return say(`unknown ${key} “${String(value)}”. Known ${key}s: ${known.join(", ")}.`);
    }
    default:
      return prefix(issue.message);
  }
}

/** The size of a text in bytes, as it is stored. */
function bytesOf(text: string): number {
  return new TextEncoder().encode(text).length;
}

/**
 * Checks a building description: the pasted text, or the value already read from JSON. `floors` is the project's
 * N of G + N when known: then floor rows and wings above the building are also refused. The problems are in plain
 * words and say where ("Side 1, bay 2: unknown part “balconi-frame”…").
 */
export function checkElevation(
  input: unknown,
  options: { floors?: number | null } = {},
): ElevationCheck {
  let value = input;
  let text: string;
  if (typeof input === "string") {
    text = input;
    if (bytesOf(text) > ELEVATION_LIMIT_BYTES)
      return { ok: false, problems: [tooBig(bytesOf(text))] };
    try {
      value = JSON.parse(text) as unknown;
    } catch {
      return {
        ok: false,
        problems: [
          "The text is not valid JSON. Check for a missing comma, quote or bracket, or a comma after the last item.",
        ],
      };
    }
  } else {
    try {
      text = JSON.stringify(input) ?? "";
    } catch {
      return { ok: false, problems: ["The description must be plain JSON data."] };
    }
  }
  const bytes = bytesOf(text);
  if (bytes > ELEVATION_LIMIT_BYTES) return { ok: false, problems: [tooBig(bytes)] };
  const parsed = elevationSchema.safeParse(value);
  if (!parsed.success) {
    const problems = [...new Set(parsed.error.issues.map((issue) => describe(issue, value)))];
    return { ok: false, problems: problems.slice(0, MOST_PROBLEMS) };
  }
  const floors = options.floors ?? null;
  const problems = floors === null ? [] : floorProblems(parsed.data, floors);
  if (problems.length > 0) return { ok: false, problems: problems.slice(0, MOST_PROBLEMS) };
  return { ok: true, description: parsed.data, bytes };
}

function tooBig(bytes: number): string {
  return `The description is ${(bytes / 1024).toFixed(1)} KB; the most is ${String(ELEVATION_LIMIT_BYTES / 1024)} KB. Leave out sides that are plain wall with windows.`;
}

/** Problems that need the building's own floors: rows and wings above its top floor. */
function floorProblems(description: ElevationDescription, floors: number): string[] {
  const problems: string[] = [];
  const building = `G + ${String(floors)}`;
  for (const [key, side] of Object.entries(description.sides ?? {})) {
    for (const floor of Object.keys(side.floors ?? {})) {
      if (floor !== "top" && Number(floor) > floors)
        problems.push(
          `Side ${key}: floor ${floor} is above the building's top floor (${building}).`,
        );
    }
    side.bays.forEach((bay, index) => {
      const above = (bay.floors ?? []).filter(
        (floor): floor is number => floor !== "top" && floor > floors,
      );
      if (above.length > 0)
        problems.push(
          `Side ${key}, bay ${String(index + 1)}: floor ${String(above[0])} is above the building's top floor (${building}).`,
        );
    });
  }
  (description.wings ?? []).forEach((wing, index) => {
    if (wing.floorsLower >= floors)
      problems.push(
        `Wing ${String(index + 1)}: ${String(wing.floorsLower)} floors lower leaves no floor above the ground floor of a ${building} building.`,
      );
  });
  return problems;
}

/**
 * The fixed lists and limits of a floor layout (ADR-247): room kinds, opening kinds, furniture kinds, compass
 * directions and the tolerances of the check rules. Plain constants with no framework, shared by the rules
 * (schema.ts, rules.ts), the check picture (svg.ts) and, later, the live floor's kits and the Blender script. A new
 * kind is added here first, then wherever it is drawn.
 */

/** The only version so far. A later version gets its own rules; old layouts keep working. */
export const FLOOR_LAYOUT_VERSION = 1;

/** The largest layout, in bytes of its text. A floor of eight flats with furniture is about 40 KB. */
export const FLOOR_LAYOUT_LIMIT_BYTES = 64 * 1024;

/** The highest floor number a layout can cover (as `project_units.floor_number`: 0 is the ground floor). */
export const FLOOR_LAYOUT_MAX_FLOOR = 200;

/** How many of each thing one layout can hold. */
export const FLOOR_LAYOUT_LIMITS = {
  floors: 200,
  flats: 24,
  rooms: 300,
  walls: 600,
  openingsPerWall: 16,
  furniture: 900,
  extraParts: 3,
  cutouts: 4,
  cameras: 4,
} as const;

/** The furthest any point may be from the drawing's origin, in feet. */
export const FLOOR_LAYOUT_REACH = 500;

/** What a room is; the live floor picks its floor finish and the Blender script its look from this. */
export const ROOM_KINDS = [
  "living",
  "bedroom",
  "kitchen",
  "toilet",
  "balcony",
  "utility",
  "pooja",
  "study",
  "common",
  "stairs",
  "lift",
] as const;
export type RoomKind = (typeof ROOM_KINDS)[number];

/** Room kinds that belong to the building rather than a flat: their rooms have `"flat": null`. */
export const COMMON_ROOM_KINDS: readonly RoomKind[] = ["common", "stairs", "lift"];

/** What a gap in a wall is. */
export const OPENING_KINDS = [
  "door",
  "main-door",
  "open",
  "glass-door",
  "window",
  "ventilator",
] as const;
export type OpeningKind = (typeof OPENING_KINDS)[number];

/** Openings a person walks through: they count for rule 3 and keep their doorway clear (rule 6). */
export const PASSABLE_OPENINGS: readonly OpeningKind[] = [
  "door",
  "main-door",
  "open",
  "glass-door",
];

/** What a wall is: a full wall up to the ceiling, or a low parapet (a balcony edge, a stair railing). */
export const WALL_KINDS = ["wall", "parapet"] as const;

/** Furniture the live floor draws as blocks and the Blender script as models. */
export const FURNITURE_KINDS = [
  "armchair",
  "basin",
  "bed",
  "chair",
  "coffee-table",
  "counter",
  "desk",
  "dining-table",
  "dressing-table",
  "fridge",
  "plant",
  "pooja-unit",
  "rug",
  "shoe-rack",
  "shower",
  "side-table",
  "sofa",
  "tv-unit",
  "wardrobe",
  "washer",
  "wc",
] as const;

/** Furniture this low lies flat on the floor (a rug): it may run under a doorway. */
export const FLAT_ON_FLOOR_HEIGHT = 0.1;

/** Which way a piece of furniture's front looks: 0 down the page, 90 to the right, 180 up, 270 to the left. */
export const FACINGS = [0, 90, 180, 270] as const;

/** Compass directions, for the direction the top of the drawing points to. */
export const COMPASS_DIRECTIONS = [
  "north",
  "north-east",
  "east",
  "south-east",
  "south",
  "south-west",
  "west",
  "north-west",
] as const;

/** Rule 1: the narrowest door, glass door or open side a person can walk through, in feet. */
export const MIN_DOOR_WIDTH = 2;

/** Rule 4: how far a room's drawn size (inside its walls) may be from its printed label, in feet, each way. */
export const LABEL_TOLERANCE = 0.75;

/** Rule 5: how far a flat's room area may be from its stated area without a note (a share of the stated area). */
export const AREA_TOLERANCE = 0.1;

/** Rule 6: how far out from each face of a wall a doorway reaches; furniture there must leave 2 ft of it free. */
export const DOORWAY_DEPTH = 1.5;

/** Rule 6: how far furniture may reach into a wall's thickness, in feet (the drawing is read to about this much). */
export const FURNITURE_INTO_WALL = 0.1;

/** How close two lines must be to count as the same line, in feet (the drawing is read to a tenth of a foot). */
export const SAME_LINE = 0.05;

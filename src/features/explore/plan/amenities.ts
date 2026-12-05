/**
 * Amenities on a site (plan step 7, ADR-233 part 3): the project's own amenities list is free text ("Swimming Pool",
 * "Children's play area", "Gym"), so a small matcher turns each name into one of the kinds the scene can draw, and a
 * name it does not know draws nothing. Then each kind gets a spot on the site's open ground, clear of the towers,
 * villas, plots, roads, the parking strip, the entrance and front grounds (plan step 7b) and the crane. Pure: the same
 * site always gets the same spots, and the rules are unit tested.
 */

/** The amenities the scene draws. A gym and a clubhouse are one block. */
export type AmenityKind = "pool" | "clubhouse" | "court" | "track" | "play";

/** The kinds in the order they are placed: the biggest first, so the small ones fill what is left. */
export const AMENITY_KINDS: readonly AmenityKind[] = [
  "track",
  "pool",
  "court",
  "clubhouse",
  "play",
];

/** One amenity on a site, in the site's own metres (middle at 0, 0). The box holds every part of it. */
export type AmenityPlan = {
  kind: AmenityKind;
  east: number;
  south: number;
  width: number;
  depth: number;
};

/** A box on the site (the same shape as the building plan's boxes). */
type Box = { east: number; south: number; width: number; depth: number };

/** The ground each kind needs, long side first (metres). The pool's box includes its deck. */
export const AMENITY_SIZE: Readonly<Record<AmenityKind, { long: number; short: number }>> = {
  track: { long: 26, short: 14 },
  pool: { long: 18, short: 11 },
  court: { long: 20, short: 12 },
  clubhouse: { long: 15, short: 11 },
  play: { long: 10, short: 8 },
};

/** The words of a name, in lower case, without punctuation ("Children's Park" → children, s, park). */
function wordsOf(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter((word) => word.length > 0);
}

const POOL_NOT = ["car", "table", "billiard", "billiards", "snooker"];
/** Games played on an outdoor court: the name alone means a court ("Badminton", "Tennis court"). */
const GAMES = [
  "tennis",
  "badminton",
  "basketball",
  "volleyball",
  "squash",
  "futsal",
  "pickleball",
  "throwball",
];
/** Words that make a "court" a sports court (so "food court" is not one). */
const COURT_KINDS = ["sports", "sport", "multi", "multipurpose", "games", "play", "game"];
const MOVING = ["jogging", "walking", "running", "cycling", "jog", "walk"];
const TRACKS = ["track", "tracks", "trail", "path", "pathway", "loop"];
const CHILDREN = ["children", "childrens", "child", "kids", "kid", "tot", "toddler", "toddlers"];
const PLAY_PLACES = ["area", "ground", "zone", "park", "space", "garden", "play"];

/** The kind one amenity name is drawn as, or null when the scene does not draw it. */
export function amenityKindOf(name: string): AmenityKind | null {
  const words = wordsOf(name);
  const has = (list: readonly string[]) => words.some((word) => list.includes(word));
  const joined = words.join("");
  if ((has(["pool", "pools"]) || joined.includes("swimmingpool")) && !has(POOL_NOT)) return "pool";
  if (has(["table"])) return null; // table tennis is played indoors
  if (has(GAMES) && !has(["club", "room", "hall"])) return "court";
  if (has(["court", "courts"]) && has(COURT_KINDS)) return "court";
  if ((has(MOVING) && has(TRACKS)) || has(["jogging"]) || joined.includes("joggingtrack")) {
    return "track";
  }
  if (has(["gym", "gymnasium", "fitness", "clubhouse", "club"]) || joined.includes("clubhouse")) {
    return "clubhouse";
  }
  if (has(["playground", "playarea"]) || (has(["play"]) && has(PLAY_PLACES))) return "play";
  if (has(CHILDREN) && has(PLAY_PLACES)) return "play";
  return null;
}

/** The kinds a project's list asks for: each at most once, in placing order. Unknown names are left out. */
export function amenityKinds(names: readonly string[]): AmenityKind[] {
  const wanted = new Set<AmenityKind>();
  for (const name of names) {
    const kind = amenityKindOf(name);
    if (kind) wanted.add(kind);
  }
  return AMENITY_KINDS.filter((kind) => wanted.has(kind));
}

/** How far amenities keep from the site's edge (the wall, the fence and the row of trees inside it). */
export const EDGE_MARGIN = 2.5;
/** How far amenities keep from what is already on the site. */
export const GAP = 1.5;
/** The grid the search steps over, in metres. */
const STEP = 2;

function overlaps(box: Box, others: readonly Box[], margin: number): boolean {
  return others.some(
    (other) =>
      Math.abs(box.east - other.east) < (box.width + other.width) / 2 + margin &&
      Math.abs(box.south - other.south) < (box.depth + other.depth) / 2 + margin,
  );
}

/**
 * The best free spot for a box of `long` by `short` metres on a site of `width` by `depth`, either way round, or null
 * when it fits nowhere. Spots near `anchor` win (the open middle in front of the buildings, which the camera sees).
 */
export function freeSpot(
  site: { width: number; depth: number },
  size: { long: number; short: number },
  taken: readonly Box[],
  anchor: { east: number; south: number },
): Box | null {
  let best: Box | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  const turns: [number, number][] = [
    [size.long, size.short],
    [size.short, size.long],
  ];
  for (const [width, depth] of turns) {
    const reachEast = site.width / 2 - EDGE_MARGIN - width / 2;
    const reachSouth = site.depth / 2 - EDGE_MARGIN - depth / 2;
    if (reachEast < 0 || reachSouth < 0) continue;
    const stepsEast = Math.floor((reachEast * 2) / STEP);
    const stepsSouth = Math.floor((reachSouth * 2) / STEP);
    for (let row = 0; row <= stepsSouth; row += 1) {
      const south = -reachSouth + row * STEP;
      for (let column = 0; column <= stepsEast; column += 1) {
        const east = -reachEast + column * STEP;
        const score =
          Math.hypot(east - anchor.east, south - anchor.south) + (width < depth ? 0.5 : 0);
        if (score >= bestScore) continue;
        const box = { east, south, width, depth };
        if (overlaps(box, taken, GAP)) continue;
        best = box;
        bestScore = score;
      }
    }
  }
  return best;
}

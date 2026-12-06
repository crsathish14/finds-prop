import { seededRandom } from "../../../plan/random";
import type { SkinKind } from "../../../plan/elevation";

/**
 * The pictures of a described building's panels (ADR-237), drawn by the app's own code as numbers (light amounts and
 * see-through masks, no colours: each copy is tinted by its colour name). Never cut from a builder's picture.
 *
 * - Boards: wood-look boards, light amounts with a dark joint between boards and a soft grain along each board.
 * - Screens ("tree", "leaves", "lines", "dots"), bar railings and gate slats: masks, full where the panel is solid
 *   and empty where it is open, each inside a solid border.
 *
 * Values are RGBA rows from the bottom of the picture up (as three.js reads a data picture). A mask repeats its value
 * in red, green and blue (three.js reads a see-through mask from green).
 */

/** The size of each picture, in pixels: boards are square, the others as tall as a floor is to a screen's width. */
export const SKIN_SIZE = { boards: 64, panelWidth: 64, panelHeight: 128 } as const;

/** How many boards one boards picture holds (a picture spans one floor, so boards are ~0.4 m). */
const BOARDS = 8;

/** A picture of light amounts or a mask, `width` by `height`, from a function of the pixel (0 to 1). */
function picture(
  width: number,
  height: number,
  value: (column: number, row: number) => number,
): Uint8Array {
  const values = new Uint8Array(width * height * 4);
  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      const amount = Math.round(Math.min(Math.max(value(column, row), 0), 1) * 255);
      const at = (row * width + column) * 4;
      values.fill(amount, at, at + 3);
      values[at + 3] = 255;
    }
  }
  return values;
}

/** Wood-look boards, running across (horizontal) or up (vertical) the panel. */
export function boardValues(
  direction: "horizontal" | "vertical",
  size = SKIN_SIZE.boards,
): Uint8Array {
  const random = seededRandom(`boards-${direction}`);
  const shades = Array.from({ length: BOARDS }, () => 0.82 + random() * 0.18);
  const board = size / BOARDS;
  return picture(size, size, (column, row) => {
    const across = direction === "horizontal" ? row : column;
    const along = direction === "horizontal" ? column : row;
    const index = Math.floor(across / board);
    const within = across - index * board;
    if (within < 1) return 0.42;
    const grain = 0.04 * Math.sin((along / size) * Math.PI * 6 + index * 1.7);
    return (shades[index] ?? 0.9) + grain;
  });
}

/** The distance from a point to a line segment. */
function toSegment(
  east: number,
  up: number,
  from: readonly number[],
  to: readonly number[],
): number {
  const [fromEast = 0, fromUp = 0] = from;
  const [toEast = 0, toUp = 0] = to;
  const runEast = toEast - fromEast;
  const runUp = toUp - fromUp;
  const length = runEast * runEast + runUp * runUp || 1;
  const share = Math.min(
    Math.max(((east - fromEast) * runEast + (up - fromUp) * runUp) / length, 0),
    1,
  );
  return Math.hypot(east - (fromEast + runEast * share), up - (fromUp + runUp * share));
}

type Branch = { from: [number, number]; to: [number, number]; thick: number };

/** A tree's trunk and branches, in shares of the panel (0 to 1 across and up), splitting as they rise. */
function treeBranches(): Branch[] {
  const random = seededRandom("screen-tree");
  const branches: Branch[] = [];
  const grow = (
    from: [number, number],
    angle: number,
    length: number,
    thick: number,
    depth: number,
  ) => {
    const to: [number, number] = [
      from[0] + Math.sin(angle) * length * 0.5,
      from[1] + Math.cos(angle) * length,
    ];
    branches.push({ from, to, thick });
    if (depth === 0) return;
    const spread = 0.35 + random() * 0.25;
    grow(to, angle - spread, length * 0.72, thick * 0.68, depth - 1);
    grow(to, angle + spread, length * 0.72, thick * 0.68, depth - 1);
    if (random() < 0.4)
      grow(to, angle + (random() - 0.5) * 0.3, length * 0.6, thick * 0.6, depth - 1);
  };
  grow([0.5, 0.02], 0, 0.3, 0.07, 5);
  return branches;
}

/** Leaf shapes scattered over the panel: middle, size and slant, in shares of the panel. */
function leafSpots(): { east: number; up: number; size: number; slant: number }[] {
  const random = seededRandom("screen-leaves");
  return Array.from({ length: 34 }, () => ({
    east: 0.1 + random() * 0.8,
    up: 0.05 + random() * 0.9,
    size: 0.05 + random() * 0.05,
    slant: random() * Math.PI,
  }));
}

/** The border every mask has: solid for this many shares of the panel's width. */
const BORDER = 0.05;

/** A see-through mask for a panel kind: 1 where the panel is solid, 0 where it is open. */
export function maskValues(
  kind: Exclude<SkinKind, "boards-horizontal" | "boards-vertical">,
  width: number = SKIN_SIZE.panelWidth,
  height: number = SKIN_SIZE.panelHeight,
): Uint8Array {
  const branches = kind === "screen-tree" ? treeBranches() : [];
  const leaves = kind === "screen-leaves" ? leafSpots() : [];
  const aspect = height / width;
  return picture(width, height, (column, row) => {
    const east = (column + 0.5) / width;
    const up = (row + 0.5) / height;
    const border = BORDER;
    const edge =
      east < border || east > 1 - border || up < border / aspect || up > 1 - border / aspect;
    switch (kind) {
      case "screen-tree":
        if (edge) return 1;
        return branches.some(
          (branch) =>
            toSegment(
              east,
              up * aspect,
              [branch.from[0], branch.from[1] * aspect],
              [branch.to[0], branch.to[1] * aspect],
            ) <
            branch.thick / 2,
        )
          ? 1
          : 0;
      case "screen-leaves":
        if (edge) return 1;
        return leaves.some((leaf) => {
          const across = east - leaf.east;
          const along = (up - leaf.up) * aspect;
          const turnedAcross = across * Math.cos(leaf.slant) + along * Math.sin(leaf.slant);
          const turnedAlong = -across * Math.sin(leaf.slant) + along * Math.cos(leaf.slant);
          return (turnedAcross / leaf.size) ** 2 + (turnedAlong / (leaf.size * 0.45)) ** 2 < 1;
        })
          ? 1
          : 0;
      case "screen-lines":
        return edge || column % 8 < 4 ? 1 : 0;
      case "screen-dots": {
        const cell = 8;
        const middleColumn = Math.floor(column / cell) * cell + cell / 2;
        const middleRow = Math.floor(row / cell) * cell + cell / 2;
        return edge || Math.hypot(column + 0.5 - middleColumn, row + 0.5 - middleRow) > cell * 0.3
          ? 1
          : 0;
      }
      case "bars":
        // Railing bars: a rail at the bottom and the top, and upright bars between.
        return up < 0.06 || up > 0.94 || column % 8 < 2 ? 1 : 0;
      case "slats":
        // Gate slats: a frame, and flat slats across with narrow gaps.
        return edge || row % 8 < 6 ? 1 : 0;
    }
  });
}

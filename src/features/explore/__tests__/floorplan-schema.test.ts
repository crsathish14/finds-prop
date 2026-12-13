import { describe, expect, it } from "vitest";
import { parseLabel } from "../floorplan/geometry";
import { clearSize, flatAreas, footprintOf, placeWalls, roomDots } from "../floorplan/layout";
import { FLOOR_LAYOUT_LIMIT_BYTES } from "../floorplan/parts";
import { SAMPLE_FLOOR_LAYOUT } from "../floorplan/sample";
import {
  checkFloorLayout,
  placeOf,
  readFloorLayoutShape,
  type FloorFurniture,
  type FloorLayout,
} from "../floorplan/schema";

/* eslint-disable @typescript-eslint/no-explicit-any -- the tests change layouts freely, including into wrong shapes */
type Loose = Record<string, any>;

/**
 * The smallest layout that passes every rule: one 1 RK flat (a 12 × 10 ft room) above a lobby, closed by 0.5 ft walls,
 * with its main door in the wall between them, a window and a bed.
 */
function tiny(): Loose {
  return {
    version: 1,
    project: "Test Towers",
    floors: [1, 2],
    pageUp: "north",
    flats: [{ slot: "F1", type: "1 RK", area: 125 }],
    rooms: [
      {
        flat: "F1",
        id: "f1-room",
        name: "Room",
        label: `11'6" x 9'6"`,
        kind: "living",
        across: [0, 12],
        down: [0, 10],
      },
      { flat: null, id: "lobby", name: "Lobby", kind: "common", across: [0, 12], down: [10, 14] },
    ],
    walls: [
      {
        from: [0, 0],
        to: [12, 0],
        thickness: 0.5,
        openings: [{ kind: "window", at: 4, width: 4, sill: 3, height: 4 }],
      },
      { from: [12, 0], to: [12, 14], thickness: 0.5 },
      { from: [0, 14], to: [12, 14], thickness: 0.5 },
      { from: [0, 0], to: [0, 14], thickness: 0.5 },
      {
        from: [0, 10],
        to: [12, 10],
        thickness: 0.5,
        openings: [{ kind: "main-door", flat: "F1", at: 4, width: 3.5 }],
      },
    ],
    furniture: [
      { kind: "bed", room: "f1-room", at: [3, 4], size: [4, 6.5], facing: 0, height: 1.8 },
    ],
  };
}

/** A copy of the sample, for changing. */
function sample(): Loose {
  return JSON.parse(JSON.stringify(SAMPLE_FLOOR_LAYOUT)) as Loose;
}

/** The problems of a layout that must be refused. */
function problemsOf(input: unknown): string[] {
  const result = checkFloorLayout(input);
  if (result.ok) throw new Error("expected the layout to be refused");
  return result.problems;
}

function passes(input: unknown): FloorLayout {
  const result = checkFloorLayout(input);
  if (!result.ok) throw new Error(`expected the layout to pass:\n${result.problems.join("\n")}`);
  return result.layout;
}

const room = (layout: Loose, id: string): Loose =>
  (layout.rooms as Loose[]).find((entry) => entry.id === id) ?? {};

describe("floor layouts: good ones", () => {
  it("accepts the BC Crown sample, as data and as pasted text", () => {
    passes(SAMPLE_FLOOR_LAYOUT);
    const pasted = checkFloorLayout(JSON.stringify(SAMPLE_FLOOR_LAYOUT, null, 2));
    expect(pasted.ok).toBe(true);
    if (pasted.ok) expect(pasted.bytes).toBeLessThan(FLOOR_LAYOUT_LIMIT_BYTES);
  });

  it("accepts the smallest layout and fills in the defaults", () => {
    const layout = passes(tiny());
    expect(layout.ceilingHeight).toBe(10);
    expect(layout.doorHeight).toBe(7);
    expect(layout.walls[1]?.kind).toBe("wall");
    expect(layout.walls[1]?.openings).toEqual([]);
  });

  it("reads text with a byte-order mark (a file saved by PowerShell)", () => {
    expect(checkFloorLayout(`﻿${JSON.stringify(tiny())}`).ok).toBe(true);
  });

  it("accepts every opening kind and a parapet with an open gap", () => {
    const layout = tiny();
    layout.walls[0].openings = [
      { kind: "window", at: 0.5, width: 3, sill: 3, height: 4 },
      { kind: "ventilator", at: 4, width: 1.5, sill: 6, height: 1.5 },
      { kind: "glass-door", at: 6, width: 5 },
    ];
    layout.walls[3] = {
      from: [0, 0],
      to: [0, 14],
      thickness: 0.3,
      kind: "parapet",
      height: 3.3,
      openings: [{ kind: "open", at: 8.5, width: 3 }],
    };
    layout.walls[4].openings.push({ kind: "door", at: 9, width: 2.5, height: 7 });
    passes(layout);
  });
});

describe("the fields, in plain words", () => {
  it("names a missing field and where it is", () => {
    const layout = tiny();
    delete layout.rooms[0].kind;
    expect(problemsOf(layout)).toContain("Room 1 (“f1-room”): “kind” is missing.");
  });

  it("names an unknown kind and lists the known ones", () => {
    const layout = tiny();
    layout.rooms[0].kind = "hall";
    expect(problemsOf(layout)[0]).toMatch(
      /^Room 1 \(“f1-room”\): “hall” is not allowed for “kind”\. Use one of: living, bedroom/,
    );
    const opening = tiny();
    opening.walls[0].openings[0].kind = "windw";
    expect(problemsOf(opening)).toContain(
      "Wall 1, opening 1: unknown kind “windw”. Known kinds: door, main-door, open, glass-door, window, ventilator.",
    );
  });

  it("refuses unknown fields, a wrong version and a missing pageUp", () => {
    const layout = tiny();
    layout.rooms[0].colour = "blue";
    layout.version = 2;
    delete layout.pageUp;
    const problems = problemsOf(layout);
    expect(problems).toContain("Room 1 (“f1-room”): “colour” is not a known field.");
    expect(problems).toContain("The version must be 1 (the only version so far).");
    expect(problems).toContain("“pageUp” is missing.");
  });

  it("checks the rules only once every field is right", () => {
    const layout = tiny();
    layout.flats[0].slot = "flat 1";
    expect(problemsOf(layout)).toEqual([
      "Flat 1 (“flat 1”): “slot” must be a capital letter and up to five more capitals or digits, such as F1 or S2.",
    ]);
  });

  it("asks a window for its sill and height, and a main door for its flat", () => {
    const layout = tiny();
    layout.walls[0].openings = [{ kind: "window", at: 4, width: 4 }];
    delete layout.walls[4].openings[0].flat;
    const problems = problemsOf(layout);
    expect(problems).toContain("Wall 1, opening 1: “sill” is missing.");
    expect(problems).toContain("Wall 5, opening 1: “flat” is missing.");
  });

  it("refuses links, code and badly written slots and ids", () => {
    const layout = tiny();
    layout.rooms[0].name = "<b>Room</b>";
    layout.rooms[0].note = "see www.example.com";
    layout.flats[0].slot = "flat 1";
    layout.rooms[1].id = "Lobby Area";
    const problems = problemsOf(layout);
    expect(problems).toContain(
      "Room 1 (“f1-room”): “name” may only hold letters, digits, spaces and plain punctuation.",
    );
    expect(problems).toContain("Room 1 (“f1-room”): “note” may not hold a link.");
    expect(problems).toContain(
      "Flat 1 (“flat 1”): “slot” must be a capital letter and up to five more capitals or digits, such as F1 or S2.",
    );
    expect(problems).toContain(
      "Room 2 (“Lobby Area”): “id” must be lower-case letters, digits and dashes, such as f2-kitchen.",
    );
  });

  it("refuses a flat type it does not know and furniture turned at an angle", () => {
    const layout = tiny();
    layout.flats[0].type = "2BHK";
    layout.furniture[0].facing = 45;
    const problems = problemsOf(layout);
    expect(problems).toContain(
      "Flat 1 (“F1”): “type” must be like 2 BHK, 2.5 BHK, 1 RK or Studio.",
    );
    expect(problems.some((problem) => problem.startsWith("Furniture 1 (“bed”): “45”"))).toBe(true);
  });

  it("says when the text is not JSON or is too big", () => {
    expect(problemsOf('{ "version": 1, }')[0]).toMatch(/^The text is not valid JSON/);
    const big = tiny();
    big.about = "x";
    const text = JSON.stringify(big).replace('"about":"x"', `"about":"${"x".repeat(70000)}"`);
    expect(problemsOf(text)[0]).toMatch(/^The layout is \d+\.\d KB; the most is 64 KB\./);
  });

  it("says where a path points", () => {
    expect(placeOf(["walls", 3, "openings", 1, "width"])).toEqual({
      where: "Wall 4, opening 2",
      field: "width",
    });
    expect(placeOf(["rooms", 0, "extra", 0, "across"], tiny())).toEqual({
      where: "Room 1 (“f1-room”), extra part 1",
      field: "across",
    });
    expect(placeOf(["pageUp"])).toEqual({ where: "", field: "pageUp" });
  });
});

describe("rule 1: openings fit their walls", () => {
  it("refuses an opening that runs past the end of its wall", () => {
    const layout = tiny();
    layout.walls[0].openings[0].at = 10;
    expect(problemsOf(layout)).toContain(
      "Wall 1 (0, 0 → 12, 0), opening 1 (window): it runs from 10 ft to 14 ft along the wall, but the wall is 12 ft long.",
    );
  });

  it("measures openings from the wall's “from” end, whichever way it was written", () => {
    const layout = tiny();
    layout.walls[4] = {
      from: [12, 10],
      to: [0, 10],
      thickness: 0.5,
      openings: [{ kind: "main-door", flat: "F1", at: 4.5, width: 3.5 }],
    };
    passes(layout);
  });

  it("refuses a door narrower than 2 ft", () => {
    const layout = tiny();
    layout.walls[4].openings.push({ kind: "door", at: 9, width: 1.8 });
    expect(problemsOf(layout)).toContain(
      "Wall 5 (0, 10 → 12, 10), opening 2 (door): it is 1.8 ft wide; a door, glass door or open side is at least 2 ft wide.",
    );
  });

  it("refuses openings that overlap, and a window above the ceiling", () => {
    const layout = tiny();
    layout.walls[0].openings.push({ kind: "ventilator", at: 7, width: 2, sill: 7, height: 4 });
    const problems = problemsOf(layout);
    expect(problems).toContain("Wall 1 (0, 0 → 12, 0): openings 1 and 2 overlap.");
    expect(problems).toContain(
      "Wall 1 (0, 0 → 12, 0), opening 2 (ventilator): its top (sill 7 ft + height 4 ft) is above the ceiling (10 ft).",
    );
  });

  it("refuses a wall that is not straight along one axis", () => {
    const layout = tiny();
    layout.walls[1].to = [11, 14];
    expect(problemsOf(layout)).toContain(
      "Wall 2 (12, 0 → 11, 14): a wall runs straight across or straight down the page, so its two ends share their across number or their down number.",
    );
  });

  it("asks a parapet for a height, refuses one on a full wall, and allows a parapet only open gaps", () => {
    const layout = tiny();
    layout.walls[0].kind = "parapet";
    layout.walls[1].height = 3;
    const problems = problemsOf(layout);
    expect(problems).toContain("Wall 1 (0, 0 → 12, 0): a parapet needs its “height”.");
    expect(problems).toContain(
      "Wall 1 (0, 0 → 12, 0), opening 1 (window): a parapet can only have “open” gaps.",
    );
    expect(problems).toContain(
      "Wall 2 (12, 0 → 12, 14): only a parapet has a “height”; a full wall goes up to the ceiling.",
    );
  });

  it("refuses a door height at or above the ceiling", () => {
    const layout = tiny();
    layout.doorHeight = 10;
    expect(problemsOf(layout)).toContain(
      "The door height (10 ft) must be lower than the ceiling (10 ft).",
    );
  });
});

describe("rule 2: rooms don't overlap", () => {
  it("refuses two rooms that overlap and says where", () => {
    const layout = tiny();
    layout.rooms[1].down = [9, 14];
    expect(problemsOf(layout)).toContain(
      "Rooms “f1-room” and “lobby” overlap (across 0 to 12, down 9 to 10). Move a wall; or, if one sits inside the other's corner and the other's label includes it, name it in the other's “cutouts”.",
    );
  });

  it("allows a declared cut-out, and takes its ground out of the room's area", () => {
    const layout = tiny();
    layout.flats[0].area = 120;
    layout.rooms.push({
      flat: "F1",
      id: "f1-toilet",
      name: "Toilet",
      kind: "toilet",
      across: [8, 12],
      down: [0, 5],
    });
    layout.walls.push(
      {
        from: [8, 0],
        to: [8, 5],
        thickness: 0.4,
        openings: [{ kind: "door", at: 2.5, width: 2.2 }],
      },
      { from: [8, 5], to: [12, 5], thickness: 0.4 },
    );
    expect(problemsOf(layout)[0]).toMatch(/^Rooms “f1-room” and “f1-toilet” overlap/);
    layout.rooms[0].cutouts = ["f1-toilet"];
    const checked = passes(layout);
    expect(flatAreas(checked)[0]?.rooms).toBeCloseTo(120);
  });

  it("refuses a cut-out that reaches outside its room, or is not a room", () => {
    const layout = tiny();
    layout.rooms[0].cutouts = ["lobby", "store"];
    const problems = problemsOf(layout);
    expect(problems).toContain("Room “f1-room” (Room, F1): its cut-out “store” is not a room.");
    expect(problems).toContain(
      "Room “lobby” (Lobby) is a cut-out of “f1-room” but does not lie inside it.",
    );
  });

  it("refuses an L-shape whose parts overlap or do not touch", () => {
    const layout = tiny();
    layout.rooms[0].extra = [{ across: [10, 13], down: [2, 4] }];
    expect(problemsOf(layout)).toContain(
      "Room “f1-room” (Room, F1): its parts overlap. The parts of an L-shaped room touch along an edge.",
    );
    layout.rooms[0].extra = [{ across: [20, 22], down: [0, 4] }];
    expect(problemsOf(layout)).toContain(
      "Room “f1-room” (Room, F1): extra part 1 does not touch the rest of the room.",
    );
  });
});

describe("rule 3: a way into every room, and one main door per flat", () => {
  it("refuses a room with no door and no open side", () => {
    const layout = tiny();
    layout.walls[4].openings = [];
    const problems = problemsOf(layout);
    expect(problems).toContain(
      "Room “f1-room” (Room, F1): no door, glass door or open side leads into it. Add the door from the plan, or leave the open side without a wall.",
    );
    expect(problems).toContain(
      `Flat “F1” has no main door. Give the door from the lobby "kind": "main-door" and "flat": "F1".`,
    );
  });

  it("counts an open side between two rooms (a stretch with no wall)", () => {
    const layout = tiny();
    layout.walls[4].to = [7, 10];
    layout.walls.push({ from: [7, 10], to: [12, 10], thickness: 0.5, openings: [] });
    layout.walls[4].openings = [{ kind: "main-door", flat: "F1", at: 4, width: 3 }];
    passes(layout);
    // The stretch from 7 to 12 is free of walls once its wall is taken away: an open side.
    layout.walls.pop();
    layout.walls[4].openings = [];
    expect(problemsOf(layout)).not.toContain(expect.stringMatching(/^Room “lobby”.*no door/));
  });

  it("does not count an open edge to nothing, or to the room's own other part", () => {
    const layout = tiny();
    layout.walls[1] = { from: [12, 10], to: [12, 14], thickness: 0.5 };
    layout.rooms[0].extra = [{ across: [12, 15], down: [0, 10] }];
    layout.walls.push(
      { from: [12, 0], to: [15, 0], thickness: 0.5 },
      { from: [15, 0], to: [15, 10], thickness: 0.5 },
      { from: [12, 10], to: [15, 10], thickness: 0.5 },
    );
    layout.walls[4].openings = [];
    expect(problemsOf(layout)).toContain(
      "Room “f1-room” (Room, F1): no door, glass door or open side leads into it. Add the door from the plan, or leave the open side without a wall.",
    );
  });

  it("refuses two main doors, and a main door on a wall of no room of its flat", () => {
    const layout = tiny();
    layout.walls[4].openings.push({ kind: "main-door", flat: "F1", at: 9, width: 2.5 });
    expect(problemsOf(layout)).toContain("Flat “F1” has 2 main doors; a flat has one.");
    const astray = tiny();
    astray.walls[4].openings = [];
    astray.walls[2].openings = [{ kind: "main-door", flat: "F1", at: 4, width: 3 }];
    expect(problemsOf(astray)).toContain(
      "Wall 3 (0, 14 → 12, 14), opening 1 (main-door): the main door of F1 is not on a wall of any F1 room.",
    );
  });
});

describe("rule 4: the printed label wins", () => {
  it("reads printed sizes", () => {
    expect(parseLabel(`9'4.5" x 7'6"`)).toEqual([9.375, 7.5]);
    expect(parseLabel(`10' x 12'`)).toEqual([10, 12]);
    expect(parseLabel(`10'-6" X 11'0"`)).toEqual([10.5, 11]);
    expect(parseLabel(`9'4½" × 7'6"`)).toEqual([9.375, 7.5]);
    expect(parseLabel(`9’4.5” x 7’6”`)).toEqual([9.375, 7.5]);
    expect(parseLabel("3 x 4 m")).toBeNull();
    expect(parseLabel(`9'14" x 7'`)).toBeNull();
  });

  it("measures inside the walls: the size to the centre lines less half of each wall", () => {
    // The trial's F2 kitchen: 9.2 × 8.5 ft to the centre lines, 8.7 × 8 ft inside its walls, label 9'4.5" × 7'6".
    const walls = placeWalls(sample() as FloorLayout);
    const [width, depth] = clearSize({ across: [0.5, 9.7], down: [1.6, 10.1] }, walls);
    expect(width).toBeCloseTo(8.7);
    expect(depth).toBeCloseTo(8);
  });

  it("refuses a room drawn more than 0.75 ft from its label", () => {
    const layout = tiny();
    layout.rooms[0].label = `10'6" x 9'6"`;
    expect(problemsOf(layout)).toContain(
      `Room “f1-room” (Room, F1): inside its walls it is drawn 11.5 ft × 9.5 ft, but its label 10'6" x 9'6" is 10.5 ft × 9.5 ft. The label wins: move its walls so each side is within 0.75 ft of the label.`,
    );
  });

  it("accepts a label written the other way round, and one 0.75 ft out", () => {
    const layout = tiny();
    layout.rooms[0].label = `9'6" x 11'6"`;
    passes(layout);
    layout.rooms[0].label = `10'9" x 10'3"`;
    passes(layout);
  });

  it("checks an L-shaped room's label against its main rectangle", () => {
    const layout = sample();
    const bedroom = room(layout, "f1-mbed1");
    bedroom.across = [9.2, 30.8];
    delete bedroom.extra;
    expect(problemsOf(layout)).toContain(
      `Room “f1-mbed1” (Master bedroom, F1): inside its walls it is drawn 21 ft × 8.7 ft, but its label 14'0" x 9'0" is 14 ft × 9 ft. The label wins: move its walls so each side is within 0.75 ft of the label.`,
    );
  });

  it("refuses a label that is not a size", () => {
    const layout = tiny();
    layout.rooms[0].label = "big";
    expect(problemsOf(layout)).toContain(
      `Room “f1-room” (Room, F1): the label “big” is not a size. Write it as printed, such as 9'4.5" x 7'6".`,
    );
  });
});

describe("rule 5: each flat's room area against its stated area", () => {
  it("refuses rooms well short of the stated area unless a note says why", () => {
    const layout = tiny();
    layout.flats[0].area = 200;
    expect(problemsOf(layout)).toContain(
      "Flat “F1”: its rooms add up to 120 sq ft, 40% less than its stated 200 sq ft. Check the drawing, or add an “areaNote” that says why (for example, the stated area is the saleable area, which includes the walls and a share of the lobby, stairs and lift).",
    );
    layout.flats[0].areaNote = "200 sq ft is the saleable area";
    passes(layout);
  });

  it("refuses rooms bigger than the flat, even with a note", () => {
    const layout = tiny();
    layout.flats[0].area = 100;
    layout.flats[0].areaNote = "the carpet area";
    expect(problemsOf(layout)).toContain(
      "Flat “F1”: its rooms add up to 120 sq ft, 20% more than its stated 100 sq ft. The rooms cannot be bigger than the flat: check the walls and the stated area.",
    );
  });

  it("accepts rooms within 10% of the stated area", () => {
    const layout = tiny();
    layout.flats[0].area = 132;
    passes(layout);
  });
});

describe("rule 6: furniture, dots and cameras stay in their rooms", () => {
  it("turns furniture by its facing", () => {
    const bed: FloorFurniture = {
      kind: "bed",
      room: "r",
      at: [5, 5],
      size: [4, 6],
      facing: 90,
      height: 2,
    };
    expect(footprintOf(bed)).toEqual({ across: [2, 8], down: [3, 7] });
    expect(footprintOf({ ...bed, facing: 180 })).toEqual({ across: [3, 7], down: [2, 8] });
  });

  it("refuses furniture outside its room or into a wall", () => {
    const layout = tiny();
    layout.furniture[0].at = [3, 11];
    layout.furniture.push({
      kind: "wardrobe",
      room: "f1-room",
      at: [11.2, 5],
      size: [4, 2],
      facing: 270,
      height: 7,
    });
    const problems = problemsOf(layout);
    expect(problems).toContain(
      "Furniture 1 (bed in “f1-room”): it does not stand inside its room (it covers across 1 to 5, down 7.8 to 14.3).",
    );
    expect(problems).toContain(
      "Furniture 2 (wardrobe in “f1-room”): it runs into Wall 2 (12, 0 → 12, 14).",
    );
  });

  it("keeps 2 ft of a doorway clear, but lets a rug run under it", () => {
    const layout = tiny();
    layout.furniture.push({
      kind: "plant",
      room: "f1-room",
      at: [5.5, 9],
      size: [2, 1.2],
      facing: 0,
      height: 3,
    });
    expect(problemsOf(layout)).toContain(
      "Wall 5 (0, 10 → 12, 10), opening 1 (main-door): Furniture 2 (plant in “f1-room”) leaves only 1 ft of it clear. Keep at least 2 ft of a doorway free, 1.5 ft out on each side of the wall.",
    );
    layout.furniture[1] = { ...layout.furniture[1], kind: "rug", height: 0.05 };
    passes(layout);
  });

  it("lets furniture stand beside a wide opening that still leaves 2 ft free", () => {
    const layout = tiny();
    layout.furniture.push({
      kind: "plant",
      room: "f1-room",
      at: [4.4, 9],
      size: [1.2, 1.2],
      facing: 0,
      height: 3,
    });
    passes(layout);
  });

  it("refuses a dot or a camera outside its room, and a middle that falls in a cut-out", () => {
    const layout = tiny();
    layout.rooms[0].dot = [6, 12];
    layout.rooms[0].cameras = [
      { at: [-2, 2], lookAt: [6, 5] },
      { at: [2, 2], lookAt: [2, 2] },
    ];
    const problems = problemsOf(layout);
    expect(problems).toContain("Room “f1-room” (Room, F1): its “dot” (6, 12) is outside the room.");
    expect(problems).toContain(
      "Room “f1-room” (Room, F1), camera 1: it stands outside the room (-2, 2).",
    );
    expect(problems).toContain(
      "Room “f1-room” (Room, F1), camera 2: it looks at the point it stands on.",
    );
    const holed = tiny();
    holed.flats[0].area = 115;
    holed.rooms.push({
      flat: "F1",
      id: "f1-store",
      name: "Store",
      kind: "utility",
      across: [5, 7],
      down: [4, 6.5],
    });
    holed.rooms[0].cutouts = ["f1-store"];
    holed.walls.push({
      from: [5, 6.5],
      to: [7, 6.5],
      thickness: 0.2,
      openings: [{ kind: "door", at: 0, width: 2 }],
    });
    holed.furniture[0].at = [2.5, 4];
    expect(problemsOf(holed)).toContain(
      "Room “f1-room” (Room, F1): the middle of its main rectangle is in a cut-out, so give the room a “dot” inside it.",
    );
    holed.rooms[0].dot = [9, 3];
    passes(holed);
  });
});

describe("rule 7: every name exists and is listed once", () => {
  it("refuses a room of a flat that is not listed, and a lobby that names a flat", () => {
    const layout = tiny();
    layout.rooms[0].flat = "F2";
    layout.rooms[1].flat = "F1";
    const problems = problemsOf(layout);
    expect(problems).toContain("Room “f1-room” (Room, F2): flat “F2” is not in “flats” (F1).");
    expect(problems).toContain(
      "Room “lobby” (Lobby, F1): a room of kind “common” belongs to the building, so its “flat” is null.",
    );
  });

  it("refuses slots and room ids listed twice, and a repeated floor", () => {
    const layout = tiny();
    layout.flats.push({ slot: "F1", type: "Studio", area: 300 });
    layout.rooms.push({ ...layout.rooms[1] });
    layout.floors = [1, 1];
    const problems = problemsOf(layout);
    expect(problems).toContain("Flat “F1” is listed twice; list each slot once.");
    expect(problems).toContain(
      "Room “lobby” is listed twice. Each room is listed once; an L-shaped room is one room with “extra” parts.",
    );
    expect(problems).toContain("Floor 1 is listed twice in “floors”.");
  });

  it("refuses furniture in a room that is not listed, a main door of an unknown flat and a flat with no rooms", () => {
    const layout = tiny();
    layout.furniture[0].room = "f1-bedroom";
    layout.walls[4].openings.push({ kind: "main-door", flat: "F9", at: 9, width: 2.5 });
    layout.flats.push({ slot: "F2", type: "2 BHK", area: 900, areaNote: "not drawn yet" });
    const problems = problemsOf(layout);
    expect(problems).toContain("Furniture 1 (bed in “f1-bedroom”): there is no room “f1-bedroom”.");
    expect(problems).toContain(
      "Wall 5 (0, 10 → 12, 10), opening 2 (main-door): the main door's flat “F9” is not in “flats” (F1, F2).",
    );
    expect(problems).toContain("Flat “F2” has no rooms.");
  });

  it("refuses a room that names itself as its cut-out", () => {
    const layout = tiny();
    layout.rooms[0].cutouts = ["f1-room"];
    expect(problemsOf(layout)).toContain(
      "Room “f1-room” (Room, F1): a room cannot be its own cut-out.",
    );
  });
});

describe("readings of a layout", () => {
  it("numbers the dots within each flat, in the order of the list, and skips common rooms", () => {
    const layout = passes(SAMPLE_FLOOR_LAYOUT);
    const dots = roomDots(layout);
    expect(dots.filter((dot) => dot.flat === "F2").map((dot) => dot.number)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
    expect(dots.find((dot) => dot.room === "f1-mbed1")).toMatchObject({ flat: "F1", number: 1 });
    expect(dots.some((dot) => dot.room === "lobby")).toBe(false);
  });

  it("gives each flat's room area next to its stated area", () => {
    const areas = flatAreas(passes(SAMPLE_FLOOR_LAYOUT));
    expect(areas.map((flat) => [flat.slot, flat.stated, Math.round(flat.rooms)])).toEqual([
      ["F2", 865, 660],
      ["F1", 1095, 838],
    ]);
  });

  it("reads the fields of a layout that still breaks a rule, so it can be drawn", () => {
    const layout = tiny();
    layout.rooms[1].down = [9, 14];
    expect(checkFloorLayout(layout).ok).toBe(false);
    expect(readFloorLayoutShape(layout)?.rooms).toHaveLength(2);
    expect(readFloorLayoutShape({ version: 1 })).toBeNull();
  });
});

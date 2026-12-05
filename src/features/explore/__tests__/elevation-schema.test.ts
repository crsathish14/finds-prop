import { describe, expect, it } from "vitest";
import { outlineOf, signedArea } from "../elevation/outline";
import { ELEVATION_LIMIT_BYTES } from "../elevation/parts";
import { SAMPLE_ELEVATION } from "../elevation/sample";
import { checkElevation, placeOf, type ElevationOutline } from "../elevation/schema";

/** A copy of the sample with one change made by `change`. */
function changed(change: (copy: Record<string, unknown>) => void): unknown {
  const copy = JSON.parse(JSON.stringify(SAMPLE_ELEVATION)) as Record<string, unknown>;
  change(copy);
  return copy;
}

/** The problems of a description that must be refused. */
function problemsOf(input: unknown, floors?: number): string[] {
  const result = checkElevation(input, { floors: floors ?? null });
  if (result.ok) throw new Error("expected the description to be refused");
  return result.problems;
}

const sideOne = (copy: Record<string, unknown>) =>
  (copy.sides as Record<string, { bays: Record<string, unknown>[] }>)["1"] ?? { bays: [] };

describe("building descriptions: good ones", () => {
  it("accepts the sample, as data and as pasted text", () => {
    expect(checkElevation(SAMPLE_ELEVATION).ok).toBe(true);
    const pasted = checkElevation(JSON.stringify(SAMPLE_ELEVATION, null, 2), { floors: 3 });
    expect(pasted.ok).toBe(true);
    if (pasted.ok) expect(pasted.bytes).toBeLessThan(ELEVATION_LIMIT_BYTES);
  });

  it("accepts the smallest description: a version and an outline", () => {
    expect(
      checkElevation({ version: 1, outline: { shape: "rectangle", width: 12, depth: 10 } }).ok,
    ).toBe(true);
  });

  it("accepts every outline shape from the list and a free outline with a curved side", () => {
    const outlines = [
      { shape: "L", width: 20, depth: 16, cutWidth: 8, cutDepth: 6, cut: "front-left" },
      { shape: "U", width: 24, depth: 18, cutWidth: 8, cutDepth: 8, open: "front" },
      { shape: "T", width: 24, depth: 20, stemWidth: 10, barDepth: 8 },
      { shape: "courtyard", width: 30, depth: 30, courtWidth: 12, courtDepth: 12 },
      { shape: "cut-corners", width: 20, depth: 16, cut: 3 },
      {
        shape: "points",
        points: [
          [0, 0],
          [16, 0, 1.5],
          [16, 14],
          [0, 14],
        ],
      },
    ];
    for (const outline of outlines) {
      const result = checkElevation({ version: 1, outline });
      expect(result.ok, JSON.stringify(outline)).toBe(true);
    }
  });

  it("fits bays that come within a quarter of a metre of the side's length", () => {
    expect(
      checkElevation(
        changed((copy) => {
          const bay = sideOne(copy).bays[0];
          if (bay) bay.width = 3.2;
        }),
      ).ok,
    ).toBe(true);
  });
});

describe("building descriptions: the outline's geometry", () => {
  it("numbers a rectangle's sides from the front, round to the right", () => {
    const geometry = outlineOf({ shape: "rectangle", width: 14, depth: 18 });
    expect(geometry.sides.map((side) => side.length)).toEqual([14, 18, 14, 18]);
    expect(geometry.sides[0]?.points).toEqual([
      [0, 0],
      [14, 0],
    ]);
    expect(signedArea(geometry.rings[0] ?? [])).toBeGreaterThan(0);
  });

  it("gives a courtyard its inner walls as sides 5 to 8, going the other way round", () => {
    const geometry = outlineOf({
      shape: "courtyard",
      width: 30,
      depth: 30,
      courtWidth: 10,
      courtDepth: 10,
    });
    expect(geometry.sides).toHaveLength(8);
    expect(signedArea(geometry.rings[1] ?? [])).toBeLessThan(0);
  });

  it("fills every shape exactly with its pieces", () => {
    const outlines: ElevationOutline[] = [
      { shape: "L", width: 20, depth: 16, cutWidth: 8, cutDepth: 6 },
      { shape: "U", width: 24, depth: 18, cutWidth: 8, cutDepth: 8 },
      { shape: "T", width: 24, depth: 20, stemWidth: 10, barDepth: 8, bar: "back" },
      { shape: "courtyard", width: 30, depth: 30, courtWidth: 12, courtDepth: 12 },
      { shape: "cut-corners", width: 20, depth: 16, cut: 3 },
      {
        shape: "points",
        points: [
          [0, 0],
          [16, 0],
          [16, 6],
          [8, 6],
          [8, 14],
          [0, 14],
        ],
      },
    ];
    for (const outline of outlines) {
      const geometry = outlineOf(outline);
      const ringArea =
        signedArea(geometry.rings[0] ?? []) +
        geometry.rings.slice(1).reduce((sum, ring) => sum + signedArea(ring), 0);
      const pieceArea = geometry.pieces.reduce((sum, piece) => sum + signedArea(piece), 0);
      expect(pieceArea, outline.shape).toBeCloseTo(ringArea, 6);
      for (const piece of geometry.pieces) expect(signedArea(piece)).toBeGreaterThan(0);
    }
  });
});

describe("building descriptions: mistakes are refused in plain words", () => {
  it("names an unknown part and where it is", () => {
    const problems = problemsOf(
      changed((copy) => {
        const bay = sideOne(copy).bays[1];
        if (bay) bay.part = "balconi-frame";
      }),
    );
    expect(problems[0]).toMatch(/^Side 1, bay 2: unknown part “balconi-frame”\. Known parts: wall/);
  });

  it("names an unknown field", () => {
    const problems = problemsOf(
      changed((copy) => {
        const bay = sideOne(copy).bays[1];
        if (bay) bay.railng = "glass";
      }),
    );
    expect(problems).toContain("Side 1, bay 2: “railng” is not a known field.");
  });

  it("refuses a colour code and a colour that is not on the list", () => {
    const code = problemsOf(
      changed((copy) => ((copy.colours as Record<string, string>).body = "#ff0000")),
    );
    expect(code[0]).toMatch(/^Colours: “#ff0000” is not allowed for “body”\. Use one of: white/);
    const other = problemsOf(
      changed((copy) => ((copy.colours as Record<string, string>).trim = "pink")),
    );
    expect(other[0]).toContain("“pink” is not allowed");
  });

  it("refuses free text such as a link or a picture address", () => {
    const problems = problemsOf(
      changed((copy) => {
        const bay = sideOne(copy).bays[1];
        if (bay) bay.screen = "https://example.com/tree.png";
      }),
    );
    expect(problems[0]).toMatch(/is not allowed for “screen”/);
  });

  it("refuses bays wider than their side", () => {
    const problems = problemsOf(
      changed((copy) => {
        const bay = sideOne(copy).bays[0];
        if (bay) bay.width = 5;
      }),
    );
    expect(problems).toContain("Side 1: the bays add up to 16 m but the side is 14 m long.");
  });

  it("refuses a side the outline does not have and a floor that is not a floor", () => {
    const problems = problemsOf(
      changed((copy) => {
        const sides = copy.sides as Record<string, unknown>;
        sides["9"] = { bays: [{ part: "wall", width: 3 }] };
        sides.front = { bays: [{ part: "wall", width: 3 }] };
        (sides["4"] as Record<string, unknown>).floors = { roof: [{ part: "wall", width: 3 }] };
      }),
    );
    expect(problems).toContain("Side 9: this outline has 4 sides, numbered 1 to 4.");
    expect(
      problems.some((problem) => problem.startsWith("Sides: “front” is not a side number.")),
    ).toBe(true);
    expect(problems.some((problem) => problem.startsWith("Side 4: “roof” is not a floor."))).toBe(
      true,
    );
  });

  it("refuses missing and wrong-typed values, the wrong version and sizes out of range", () => {
    expect(problemsOf(changed((copy) => (copy.version = 2)))).toContain(
      "The version must be 1 (the only version so far).",
    );
    expect(
      problemsOf(changed((copy) => ((copy.outline as Record<string, unknown>).width = "14"))),
    ).toContain("Outline: “width” must be a number.");
    expect(
      problemsOf(changed((copy) => delete (copy.outline as Record<string, unknown>).depth)),
    ).toContain("Outline: “depth” is missing.");
    expect(
      problemsOf(changed((copy) => ((copy.outline as Record<string, unknown>).width = 500))),
    ).toContain("Outline: “width” must be at most 120 m.");
    expect(problemsOf({ version: 1, outline: { shape: "oval", width: 10, depth: 10 } })[0]).toMatch(
      /^Outline: unknown shape “oval”/,
    );
  });

  it("refuses outlines that cannot be drawn", () => {
    expect(
      problemsOf({
        version: 1,
        outline: { shape: "L", width: 10, depth: 10, cutWidth: 10, cutDepth: 4 },
      })[0],
    ).toMatch(/^Outline: the L's cut \(10 m wide\) must leave at least 1 m/);
    expect(
      problemsOf({
        version: 1,
        outline: {
          shape: "points",
          points: [
            [0, 0],
            [0, 10],
            [10, 10],
            [10, 0],
          ],
        },
      })[0],
    ).toMatch(/^Outline: the points go round the wrong way/);
    expect(
      problemsOf({
        version: 1,
        outline: {
          shape: "points",
          points: [
            [0, 0],
            [10, 0],
            [0, 10],
            [10, 10],
          ],
        },
      })[0],
    ).toMatch(/wrong way|cross/);
  });

  it("refuses wings outside the outline", () => {
    const problems = problemsOf(
      changed((copy) => (copy.wings = [{ across: [10, 20], back: [0, 6], floorsLower: 1 }])),
    );
    expect(problems[0]).toMatch(/^Wing 1: it reaches outside the outline/);
  });

  it("refuses floors above the building's top when the floors are known", () => {
    const description = changed((copy) => {
      const bay = sideOne(copy).bays[1];
      if (bay) bay.floors = [1, 5];
      copy.wings = [{ across: [0, 4], back: [0, 6], floorsLower: 3 }];
    });
    expect(checkElevation(description).ok).toBe(true);
    const problems = problemsOf(description, 3);
    expect(problems).toContain("Side 1, bay 2: floor 5 is above the building's top floor (G + 3).");
    expect(problems[1]).toMatch(/^Wing 1: 3 floors lower leaves no floor/);
  });

  it("refuses a description over 16 KB and text that is not JSON", () => {
    const big = changed((copy) => {
      const bays = Array.from({ length: 40 }, () => ({
        part: "wall",
        width: 0.3,
        colour: "off-white",
      }));
      copy.sides = Object.fromEntries(
        Array.from({ length: 4 }, (_, side) => [
          String(side + 1),
          {
            bays,
            floors: Object.fromEntries(
              Array.from({ length: 6 }, (_, floor) => [String(floor + 1), bays]),
            ),
          },
        ]),
      );
    });
    expect(JSON.stringify(big).length).toBeGreaterThan(ELEVATION_LIMIT_BYTES);
    expect(problemsOf(big)[0]).toMatch(/^The description is \d+\.\d KB; the most is 16 KB\./);
    expect(problemsOf(JSON.stringify(big))[0]).toMatch(/KB; the most is 16 KB/);
    expect(problemsOf('{ "version": 1, }')[0]).toMatch(/^The text is not valid JSON/);
  });

  it("says where a path points", () => {
    expect(placeOf(["sides", "1", "floors", "top", 0, "part"])).toEqual({
      where: "Side 1, top floor, bay 1",
      field: "part",
    });
    expect(placeOf(["sides", "2", "bays", 3, "floors"])).toEqual({
      where: "Side 2, bay 4",
      field: "floors",
    });
    expect(placeOf(["top", "terrace", "planters"])).toEqual({
      where: "Top, terrace",
      field: "planters",
    });
  });
});

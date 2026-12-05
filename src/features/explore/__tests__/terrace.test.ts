import { describe, expect, it } from "vitest";
import { hasSolarRoof } from "../scene/kits/terrace";

describe("UT-explore-terrace: a tower's roof top is fixed by its place (plan step 7)", () => {
  it("gives the same answer every time for the same tower", () => {
    const tower = { east: 12.4, south: -30.2, floors: 14 };
    expect(hasSolarRoof(tower)).toBe(hasSolarRoof({ ...tower }));
  });

  it("mixes solar roofs and terrace gardens across towers", () => {
    const answers = new Set(
      [0, 1, 2, 3, 4, 5].map((step) => hasSolarRoof({ east: step * 7, south: 3, floors: 10 })),
    );
    expect(answers).toEqual(new Set([true, false]));
  });
});

import { describe, expect, it } from "vitest";
import { drawsAt, QUALITY, qualityFor } from "../quality";
import { seededRandom } from "../plan/random";

describe("UT-explore-quality: strong, normal and weak devices (ADR-234)", () => {
  it("picks strong for a big desktop, normal for a middling one or a good phone, weak for a small one", () => {
    expect(qualityFor({ cores: 12, memory: 16 })).toBe("strong");
    expect(qualityFor({ cores: 4, memory: 8 })).toBe("normal");
    expect(qualityFor({ cores: 8, memory: 8, touch: true })).toBe("normal");
    expect(qualityFor({ cores: 2, memory: 8 })).toBe("weak");
    expect(qualityFor({ cores: 8, memory: 2 })).toBe("weak");
    expect(qualityFor({ saveData: true, cores: 16, memory: 16 })).toBe("weak");
    expect(qualityFor({})).toBe("normal");
  });

  it("draws shadows only on strong devices, and caps the sharpness on weak ones", () => {
    expect(QUALITY.strong.shadows).toBe(true);
    expect(QUALITY.normal.shadows).toBe(false);
    expect(QUALITY.weak.maxPixelRatio).toBe(1);
  });

  it("tells whether a part draws at a level", () => {
    expect(drawsAt(["strong", "normal"], "weak")).toBe(false);
    expect(drawsAt(["strong", "normal"], "normal")).toBe(true);
  });

  it("gives the same random series for the same seed", () => {
    const one = seededRandom("seed");
    const other = seededRandom("seed");
    const numbers = [one(), one(), one()];
    expect([other(), other(), other()]).toEqual(numbers);
    expect(numbers.every((number) => number >= 0 && number < 1)).toBe(true);
  });
});

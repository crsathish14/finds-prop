import { describe, expect, it } from "vitest";
import { detailNumber } from "../error-detail";

describe("UT-error-detail: the number in a database refusal's DETAIL", () => {
  it("reads a whole number, and nothing else", () => {
    expect(detailNumber("3")).toBe(3);
    expect(detailNumber(" 12 ")).toBe(12);
    expect(detailNumber("-1")).toBe(-1);
    expect(detailNumber(undefined)).toBeNull();
    expect(detailNumber("")).toBeNull();
    expect(detailNumber("Key (slug)=(x) already exists.")).toBeNull();
    expect(detailNumber("2.5")).toBeNull();
  });
});

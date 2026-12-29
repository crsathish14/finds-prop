import { describe, expect, it } from "vitest";
import { draftDaysLeft } from "../draft-age";

const DAY = 86_400_000;

describe("UT-draft-age: how long a draft is kept (ADR-252)", () => {
  const saved = "2026-12-01T08:00:00.000Z";

  it("keeps a draft 3 months from the day it was last saved", () => {
    expect(draftDaysLeft(saved, Date.parse(saved))).toBe(90);
    expect(draftDaysLeft(saved, Date.parse(saved) + 30 * DAY)).toBe(60);
  });

  it("rounds a part of a day up, so the last day still says 1 day", () => {
    expect(draftDaysLeft(saved, Date.parse("2027-03-01T07:00:00.000Z"))).toBe(1);
  });

  it("never goes below zero, and reads a bad time as none left", () => {
    expect(draftDaysLeft(saved, Date.parse("2028-01-01T00:00:00.000Z"))).toBe(0);
    expect(draftDaysLeft("not a time", Date.now())).toBe(0);
  });
});

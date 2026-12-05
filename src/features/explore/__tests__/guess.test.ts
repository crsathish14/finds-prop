import { describe, expect, it } from "vitest";
import { guessCount, guessTowers, MAX_DRAWN_FLOORS } from "../plan/guess";

describe("UT-explore-guess: towers and floors when the builder has not given them (ADR-233, D2)", () => {
  it("keeps what the builder gave, and works out flats a floor from the units", () => {
    expect(guessTowers({ totalUnits: 216, towerCount: 3, floorCount: 18 })).toEqual({
      towers: 3,
      floors: 18,
      flatsPerFloor: 4,
      guessed: false,
    });
    expect(guessTowers({ totalUnits: 360, towerCount: 3, floorCount: 15 }).flatsPerFloor).toBe(8);
  });

  it("guesses about four flats a floor, 12 floors and at most six towers from the units", () => {
    expect(guessTowers({ totalUnits: 120, towerCount: null, floorCount: null })).toEqual({
      towers: 3,
      floors: 10,
      flatsPerFloor: 4,
      guessed: true,
    });
    expect(guessTowers({ totalUnits: 2000, towerCount: null, floorCount: null }).towers).toBe(6);
    expect(guessTowers({ totalUnits: 2000, towerCount: null, floorCount: null }).floors).toBe(12);
    expect(guessTowers({ totalUnits: 20, towerCount: null, floorCount: null })).toMatchObject({
      towers: 1,
      floors: 5,
    });
  });

  it("guesses the missing one of the two from the units", () => {
    expect(guessTowers({ totalUnits: 96, towerCount: 2, floorCount: null })).toMatchObject({
      towers: 2,
      floors: 12,
    });
    expect(guessTowers({ totalUnits: 96, towerCount: null, floorCount: 8 })).toMatchObject({
      towers: 3,
      floors: 8,
    });
  });

  it("draws one tower of 12 floors with no units, and an office as one tower of 10", () => {
    expect(guessTowers({ totalUnits: null, towerCount: null, floorCount: null })).toMatchObject({
      towers: 1,
      floors: 12,
    });
    expect(
      guessTowers({ totalUnits: null, towerCount: null, floorCount: null, office: true }),
    ).toMatchObject({
      towers: 1,
      floors: 10,
    });
  });

  it("never draws more than the scene's tallest tower", () => {
    expect(guessTowers({ totalUnits: null, towerCount: 1, floorCount: 120 }).floors).toBe(
      MAX_DRAWN_FLOORS,
    );
  });

  it("counts villas and plots from the units, with a default and a most", () => {
    expect(guessCount(14, 8, 24)).toBe(14);
    expect(guessCount(null, 8, 24)).toBe(8);
    expect(guessCount(500, 20, 60)).toBe(60);
  });
});

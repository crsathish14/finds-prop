/**
 * Guesses for a project whose builder has not given its towers and floors yet (ADR-233, owner's decision D2): about
 * four flats a floor, 12 floors, at most six towers, worked out from `total_units`. A number the builder gave is
 * always kept as it is (only clamped to what the scene draws).
 */

export const FLATS_PER_FLOOR = 4;
export const DEFAULT_FLOORS = 12;
export const MAX_GUESSED_TOWERS = 6;
/** The tallest tower the scene draws; a taller one keeps its real number in the tag. */
export const MAX_DRAWN_FLOORS = 60;
/** The most towers the scene draws for one project. */
export const MAX_DRAWN_TOWERS = 12;

export type TowerGuess = {
  towers: number;
  floors: number;
  flatsPerFloor: number;
  /** True when either number was guessed rather than given. */
  guessed: boolean;
};

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const positive = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

/** Towers, floors and flats a floor for an apartment, a flat or an office. */
export function guessTowers(input: {
  totalUnits: number | null;
  towerCount: number | null;
  floorCount: number | null;
  /** Offices default to one tower of 10 floors. */
  office?: boolean;
}): TowerGuess {
  const units = positive(input.totalUnits) ? Math.round(input.totalUnits) : null;
  const givenTowers = positive(input.towerCount) ? Math.round(input.towerCount) : null;
  const givenFloors = positive(input.floorCount) ? Math.round(input.floorCount) : null;
  const defaultFloors = input.office ? 10 : DEFAULT_FLOORS;

  let towers: number;
  let floors: number;
  if (givenTowers !== null && givenFloors !== null) {
    towers = givenTowers;
    floors = givenFloors;
  } else if (givenTowers !== null) {
    towers = givenTowers;
    floors =
      units === null || input.office
        ? defaultFloors
        : clamp(Math.ceil(units / (givenTowers * FLATS_PER_FLOOR)), 2, 30);
  } else if (givenFloors !== null) {
    floors = givenFloors;
    towers =
      units === null || input.office
        ? 1
        : clamp(Math.ceil(units / (givenFloors * FLATS_PER_FLOOR)), 1, MAX_GUESSED_TOWERS);
  } else if (input.office || units === null) {
    towers = 1;
    floors = defaultFloors;
  } else {
    towers = clamp(Math.ceil(units / (DEFAULT_FLOORS * FLATS_PER_FLOOR)), 1, MAX_GUESSED_TOWERS);
    floors = clamp(Math.ceil(units / (towers * FLATS_PER_FLOOR)), 2, DEFAULT_FLOORS);
  }

  const flatsPerFloor =
    units !== null && givenTowers !== null && givenFloors !== null
      ? clamp(Math.round(units / (givenTowers * givenFloors)), 2, 8)
      : FLATS_PER_FLOOR;

  return {
    towers: clamp(towers, 1, MAX_DRAWN_TOWERS),
    floors: clamp(floors, 1, MAX_DRAWN_FLOORS),
    flatsPerFloor,
    guessed: givenTowers === null || givenFloors === null,
  };
}

/** How many villas or plots to draw: the units given, or a small default, never more than `max`. */
export function guessCount(totalUnits: number | null, fallback: number, max: number): number {
  return positive(totalUnits) ? clamp(Math.round(totalUnits), 1, max) : fallback;
}

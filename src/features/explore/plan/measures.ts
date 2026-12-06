/**
 * Measures the building plans share (ADR-234), in their own module so plan/shape.ts and plan/elevation.ts can both use
 * them without importing each other. plan/shape.ts re-exports them.
 */

/** Height of one floor, in metres. */
export const FLOOR_HEIGHT = 3.2;
/** The ground floor (G) is drawn a little taller, as a lobby. */
export const GROUND_FLOOR_HEIGHT = 4;
/** How many car colours the scene offers (tokens in src/styles/explore.css). */
export const CAR_COLOURS = 5;

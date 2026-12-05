import { loadExploreFloorsSchema } from "./schemas";

/**
 * How the floors read runs, kept apart from the "use server" file so a test can build it. Anyone may ask: the floors
 * of a live project are open to guests (ADR-233, `explore_floors` is granted to anon), carry no price and no personal
 * data, and the answer is read through the cached public read, so asking again costs nothing. Nothing is written.
 */
export const loadExploreFloorsConfig = {
  name: "loadExploreFloors",
  input: loadExploreFloorsSchema,
  auth: "none" as const,
};

import type { ExploreProject } from "./types";

/**
 * Where the visitor is in the 3D world, as the address holds it (ADR-235): `/explore?city=&pick=&b=&p=&floors=1`.
 * Every step is its own address, so the browser's back button goes back one step and any step can be shared as a
 * link. Pure: parsed, checked against the projects on hand and turned back into an address here, and unit tested.
 *
 * The steps, from the top: the city; the city with one builder picked (the others sink); the builder's world; one
 * project; that project's floors.
 */

export type ExploreStep = {
  /** The city's key ("chennai"), or null for the visitor's own city. */
  city: string | null;
  /** The builder picked in the city view (their buildings stay up, the others sink). */
  pick: string | null;
  /** The builder whose world is shown. */
  builder: string | null;
  /** The project in focus, by slug. */
  project: string | null;
  /** The project's floors are open. */
  floors: boolean;
};

export type ExploreLevel = "city" | "picked" | "builder" | "project" | "floors";

/** The address of the 3D view. */
export const EXPLORE_PATH = "/explore";

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CITY_PATTERN = /^[a-z][a-z-]{1,40}$/;

type SearchValue = string | string[] | undefined | null;

function single(value: SearchValue): string | null {
  const text = Array.isArray(value) ? value[0] : value;
  return typeof text === "string" && text.length > 0 ? text.trim() : null;
}

/** Reads the step from the address. Values in the wrong shape are dropped (R-FE-11), never trusted. */
export function parseStep(read: (name: string) => SearchValue): ExploreStep {
  const city = single(read("city"))?.toLowerCase() ?? null;
  const pick = single(read("pick"))?.toLowerCase() ?? null;
  const builder = single(read("b"))?.toLowerCase() ?? null;
  const project = single(read("p"))?.toLowerCase() ?? null;
  const step: ExploreStep = {
    city: city && CITY_PATTERN.test(city) ? city : null,
    pick: pick && ID_PATTERN.test(pick) ? pick : null,
    builder: builder && ID_PATTERN.test(builder) ? builder : null,
    project: project && SLUG_PATTERN.test(project) && project.length <= 200 ? project : null,
    floors: single(read("floors")) === "1",
  };
  return tidyStep(step);
}

/**
 * How the scene is drawn, kept in the address beside the step: `evening=1` asks for the evening (lit windows and
 * street lights, plan step 7). Only strong devices draw it. The owner chose an address flag (5 Dec 2026): there is
 * no button for it, and without the flag everyone sees the day. Every address the page makes keeps the flag.
 */
export type ExploreLook = { evening?: boolean };

/** Reads the look from the address. */
export function parseLook(read: (name: string) => SearchValue): ExploreLook {
  return single(read("evening")) === "1" ? { evening: true } : {};
}

/** The step from a page's `searchParams` object. */
export function stepFromSearch(search: Record<string, SearchValue>): ExploreStep {
  return parseStep((name) => search[name]);
}

/** Keeps the step's parts consistent: floors need a project, and a builder's world clears the pick. */
export function tidyStep(step: ExploreStep): ExploreStep {
  const project = step.project;
  const builder = step.builder;
  return {
    city: step.city,
    pick: builder ? null : step.pick,
    builder,
    project,
    floors: Boolean(project) && step.floors,
  };
}

/**
 * Checks a step against the projects on hand: a builder or project that is not among them is dropped, and a project
 * given without its builder gets it. A project of another builder than the one named wins (the link was edited).
 */
export function resolveStep(step: ExploreStep, projects: readonly ExploreProject[]): ExploreStep {
  const project = step.project ? projects.find((one) => one.slug === step.project) : undefined;
  const builderKnown = (id: string | null) =>
    id !== null && projects.some((one) => one.builderId === id);
  if (project) {
    return tidyStep({ ...step, builder: project.builderId, pick: null, project: project.slug });
  }
  const builder = builderKnown(step.builder) ? step.builder : null;
  const pick = builder ? null : builderKnown(step.pick) ? step.pick : null;
  return tidyStep({ ...step, builder, pick, project: null, floors: false });
}

/** How deep the step is. */
export function levelOf(step: ExploreStep): ExploreLevel {
  if (step.project && step.floors) return "floors";
  if (step.project) return "project";
  if (step.builder) return "builder";
  if (step.pick) return "picked";
  return "city";
}

/** One step back: floors → project → builder → the city with that builder picked → the city. */
export function backOf(step: ExploreStep): ExploreStep {
  switch (levelOf(step)) {
    case "floors":
      return { ...step, floors: false };
    case "project":
      return { ...step, project: null, floors: false };
    case "builder":
      return { city: step.city, pick: step.builder, builder: null, project: null, floors: false };
    case "picked":
      return { city: step.city, pick: null, builder: null, project: null, floors: false };
    default:
      return step;
  }
}

/**
 * The address of a step (and the look, when one is given). Empty parts are left out, so the city alone is
 * `/explore?city=chennai`.
 */
export function hrefOf(step: ExploreStep, look: ExploreLook = {}): string {
  const search = new URLSearchParams();
  if (step.city) search.set("city", step.city);
  if (step.pick && !step.builder) search.set("pick", step.pick);
  if (step.builder) search.set("b", step.builder);
  if (step.project) search.set("p", step.project);
  if (step.project && step.floors) search.set("floors", "1");
  if (look.evening) search.set("evening", "1");
  const query = search.toString();
  return query ? `${EXPLORE_PATH}?${query}` : EXPLORE_PATH;
}

/**
 * Where a change of the header's city takes the world (owner's request, 5 Dec 2026): to the top of the new city, with
 * the pick, builder, project and floors cleared, as if its clouds link had been used. Nothing when the header's city
 * did not change (the first load, where the address's own city wins) or when the new city is already on screen.
 * `before` is the header's city at the last render, `shownCity` the city on screen then.
 */
export function headerCityStep(
  before: string,
  now: string,
  shownCity: string | null,
): ExploreStep | null {
  if (now === before || now === shownCity || !CITY_PATTERN.test(now)) return null;
  return { city: now, pick: null, builder: null, project: null, floors: false };
}

/** True when two steps are the same place. */
export function sameStep(first: ExploreStep, second: ExploreStep): boolean {
  return hrefOf(first) === hrefOf(second);
}

/** What a tap leads to: a project's site (with its builder), a tower of it, or empty ground. */
export type ExploreTap =
  | { kind: "ground" }
  | { kind: "site"; builderId: string; projectId: string; tower: boolean }
  | { kind: "floor"; floor: number };

/**
 * The next step after a tap (plan section 1). Empty ground goes back one step. In the city a building picks its
 * builder; a building of the picked builder flies into the builder's world; in a builder's world a project flies in;
 * a project's tower opens its floors. A building of another builder always picks that builder in the city.
 * `towers` says whether the project in focus can open floors (an apartment or office project).
 */
export function nextStep(
  step: ExploreStep,
  tap: ExploreTap,
  projects: readonly ExploreProject[],
  towers: (projectSlug: string) => boolean,
): ExploreStep {
  if (tap.kind === "ground") return backOf(step);
  if (tap.kind === "floor") return step;
  const project = projects.find((one) => one.id === tap.projectId);
  if (!project) return backOf(step);
  const level = levelOf(step);
  const own = step.builder ?? step.pick;
  if (own !== tap.builderId || level === "city") {
    return { city: step.city, pick: tap.builderId, builder: null, project: null, floors: false };
  }
  if (level === "picked") {
    return { city: step.city, pick: null, builder: tap.builderId, project: null, floors: false };
  }
  if (step.project === project.slug) {
    if (level === "project" && tap.tower && towers(project.slug)) return { ...step, floors: true };
    return step;
  }
  return { ...step, project: project.slug, floors: false };
}

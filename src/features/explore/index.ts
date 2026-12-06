/**
 * Explore in 3D (ADR-233, ADR-234, ADR-235): the city of live projects, a builder's world and one project, drawn by the
 * app from the projects' own data. Layers: data (types, queries) → building plan (plan/, pure) → drawing kits
 * (scene/kits) → light and atmosphere (scene/light) → camera and touch (camera/) → quality levels (quality.ts); the
 * page (ExploreScreen, ExploreStage, ExploreWorld) keeps the scene and the address together.
 */
export { ExploreCanvas, canDraw3d, type ExploreView } from "./explore-canvas.client";
export { ExploreScreen } from "./explore-screen";
export { ProjectTurntableSlot } from "./project-turntable-slot";
export { ExploreWorld } from "./explore-world.client";
export { planCity, planBuilder, type CityPlan } from "./plan/world";
export { cityKeyOf } from "./plan/cities";
export { SAMPLE_CHENNAI, SAMPLE_ELEVATION_PROJECT, SAMPLE_PROJECTS } from "./sample";
export {
  checkElevation,
  elevationSchema,
  type ElevationCheck,
  type ElevationDescription,
} from "./elevation/schema";
export { EXPLORE_PATH, hrefOf as exploreHref, type ExploreStep } from "./state";
export type { ExploreCityKey, ExploreFloor, ExploreProject } from "./types";
// The admin's "3D building" box (ADR-237 part 2): its read and its three actions.
export { removeProjectElevation, saveProjectElevation, undoProjectElevation } from "./actions";
export { getProjectElevation } from "./elevation/service";
export {
  ELEVATION_KINDS,
  type ElevationOutcome,
  type ElevationRefusal,
  type ProjectElevationState,
} from "./elevation/admin";
export { ProjectElevationBox } from "./elevation-box.client";

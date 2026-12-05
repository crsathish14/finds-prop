/**
 * Explore in 3D (ADR-233, ADR-234): the city of live projects, a builder's world and one project, drawn by the app
 * from the projects' own data. Layers: data (types) → building plan (plan/, pure) → drawing kits (scene/kits) →
 * light and atmosphere (scene/light) → camera and touch (camera/) → quality levels (quality.ts).
 */
export { ExploreCanvas, canDraw3d, type ExploreView } from "./explore-canvas.client";
export { planCity, planBuilder, type CityPlan } from "./plan/world";
export { cityKeyOf } from "./plan/cities";
export { SAMPLE_PROJECTS } from "./sample";
export type { ExploreCityKey, ExploreFloor, ExploreProject } from "./types";

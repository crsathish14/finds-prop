import { Group, type Mesh, type Object3D } from "three";
import type { CityPlan, PlacedSite } from "../plan/world";
import { drawsAt, type QualitySettings } from "../quality";
import { Batches, type PickInfo } from "./batches";
import { drawGround } from "./ground";
import { AMENITY_KITS } from "./kits/amenities";
import { boardKit } from "./kits/board";
import { carKit } from "./kits/car";
import { coworkingKit } from "./kits/coworking";
import { craneKit } from "./kits/crane";
import { elevationKit } from "./kits/elevation/building";
import { elevationCompoundKit } from "./kits/elevation/compound";
import { entranceKit } from "./kits/entrance";
import type { Kit, KitContext } from "./kits/kit";
import { landKit } from "./kits/land";
import { officeKit } from "./kits/office";
import { plotKit } from "./kits/plot";
import { towerKit } from "./kits/tower";
import { treeKit } from "./kits/tree";
import { villaKit } from "./kits/villa";
import { wallKit } from "./kits/wall";
import type { Kitbag } from "./materials";

/**
 * Draws a city plan (ADR-234): the ground, then each builder's sites in a group of their own (so a builder's
 * buildings can sink together when another builder is picked), every part drawn by its kit when the quality level
 * allows it. Repeated parts are instanced per builder.
 */

export type DrawnWorld = {
  root: Group;
  ground: Group;
  /** One group per builder, by builder id. */
  builders: Map<string, Group>;
  /** The tower bodies of each project, by project id (hidden while that project's floors are open). */
  towers: Map<string, Mesh[]>;
  /** Parts that turn slowly while the scene draws (cranes' jibs). */
  spinners: Object3D[];
};

function run<Part>(kit: Kit<Part>, context: KitContext, part: Part): void {
  if (drawsAt(kit.levels, context.quality)) kit.draw(context, part);
}

function drawSite(site: PlacedSite, context: KitContext): void {
  const { plan } = site;
  run(wallKit, context, plan);
  run(entranceKit, context, plan);
  // A tower with a building description (ADR-237) is drawn from it; the others are guessed as before.
  for (const tower of plan.towers)
    run(
      tower.elevation ? elevationKit : plan.kind === "office" ? officeKit : towerKit,
      context,
      tower,
    );
  if (plan.towers[0]?.elevation) run(elevationCompoundKit, context, plan);
  plan.villas.forEach((villa, index) => run(villaKit, context, { ...villa, index }));
  if (plan.plots.length > 0 || plan.kind === "plot")
    run(plotKit, context, { plots: plan.plots, roads: plan.roads });
  else if (plan.roads.length > 0) run(plotKit, context, { plots: [], roads: plan.roads });
  if (plan.lowBlock) run(coworkingKit, context, plan.lowBlock);
  if (plan.kind === "vacant_land") run(landKit, context, { width: plan.width, depth: plan.depth });
  for (const amenity of plan.amenities) run(AMENITY_KITS[amenity.kind], context, amenity);
  for (const tree of plan.trees) run(treeKit, context, tree);
  for (const car of plan.cars) run(carKit, context, car);
  if (plan.crane) run(craneKit, context, plan.crane);
  if (plan.board) run(boardKit, context, plan.board);
}

export function drawWorld(plan: CityPlan, bag: Kitbag, quality: QualitySettings): DrawnWorld {
  const root = new Group();
  root.name = "explore-world";
  const builders = new Map<string, Group>();
  const towers = new Map<string, Mesh[]>();
  const spinners: Object3D[] = [];

  // The ground and its trees.
  const groundBatches = new Batches();
  const groundTrees = new Group();
  const groundPick: PickInfo = { projectId: "", builderId: "" };
  const ground = drawGround(plan, bag, groundBatches, quality, {
    bag,
    batches: groundBatches,
    group: groundTrees,
    quality: quality.level,
    shadows: quality.shadows,
    pick: groundPick,
    east: 0,
    south: 0,
    plan: plan.sites[0]?.plan ?? ({} as never),
    towerMeshes: [],
  });
  groundBatches.build(groundTrees, quality.shadows);
  for (const tree of groundTrees.children) tree.userData.picks = undefined;
  ground.add(groundTrees);
  root.add(ground);

  // Each builder's sites.
  const byBuilder = new Map<string, PlacedSite[]>();
  for (const site of plan.sites) {
    const list = byBuilder.get(site.project.builderId) ?? [];
    list.push(site);
    byBuilder.set(site.project.builderId, list);
  }
  for (const [builderId, sites] of byBuilder) {
    const group = new Group();
    group.name = `builder-${builderId}`;
    group.userData.builderId = builderId;
    const batches = new Batches();
    for (const site of sites) {
      const towerMeshes: Mesh[] = [];
      drawSite(site, {
        bag,
        batches,
        group,
        quality: quality.level,
        shadows: quality.shadows,
        pick: { projectId: site.project.id, builderId },
        east: site.east,
        south: site.south,
        plan: site.plan,
        builderName: site.project.builderName,
        towerMeshes,
        spinners,
      });
      towers.set(site.project.id, towerMeshes);
    }
    batches.build(group, quality.shadows);
    builders.set(builderId, group);
    root.add(group);
  }
  return { root, ground, builders, towers, spinners };
}

/** Frees every geometry the world made itself (the shared ones belong to the kitbag). */
export function disposeWorld(world: DrawnWorld, bag: Kitbag): void {
  const shared = new Set([
    bag.box,
    bag.cylinder,
    bag.roundCrown,
    bag.coneCrown,
    bag.hipRoof,
    bag.disc,
    bag.plane,
    bag.shadeEdge,
    bag.shadeCorner,
  ]);
  world.root.traverse((object) => {
    const mesh = object as Mesh;
    if (mesh.geometry && !shared.has(mesh.geometry)) mesh.geometry.dispose();
  });
}

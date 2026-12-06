import type { Group, Mesh, Object3D } from "three";
import type { QualityLevel } from "../../quality";
import type { SitePlan } from "../../plan/shape";
import type { Batches, PickInfo } from "../batches";
import type { Kitbag } from "../materials";

/**
 * A drawing kit draws one kind of part (a tower, a balcony, a tree...) from its plan (ADR-234). Kits know nothing of
 * the camera or the page; each says on which quality levels it draws, and the world asks `drawsAt` before calling it.
 * Repeated parts go into the batches (instancing); one-off parts (a tower's body, whose facade repeats depend on its
 * size) are added to the group directly.
 */

export type KitContext = {
  bag: Kitbag;
  batches: Batches;
  /** The builder's group: everything of one builder, so it can sink as one when another builder is picked. */
  group: Group;
  quality: QualityLevel;
  shadows: boolean;
  /** What a tap on this site picks. */
  pick: PickInfo;
  /** The site's place in the world. */
  east: number;
  south: number;
  plan: SitePlan;
  /** The builder's name, for the sign on its towers; empty or missing draws no sign (a guest's made-up city). */
  builderName?: string;
  /** Meshes of this project that the scene changes later (a tower's body hides while its floors are open). */
  towerMeshes: Mesh[];
  /** Parts that turn slowly while the scene draws (a crane's jib); their start angle is in `userData.turn`. */
  spinners?: Object3D[];
};

export type Kit<Part> = {
  name: string;
  levels: readonly QualityLevel[];
  draw: (context: KitContext, part: Part) => void;
};

export const ALL_LEVELS: readonly QualityLevel[] = ["strong", "normal", "weak"];
export const DETAIL_LEVELS: readonly QualityLevel[] = ["strong", "normal"];
export const STRONG_ONLY: readonly QualityLevel[] = ["strong"];

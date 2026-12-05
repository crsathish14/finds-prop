import { Group, Mesh, type Material } from "three";
import type { CranePlan } from "../../plan/shape";
import { placeMatrix } from "../batches";
import { ALL_LEVELS, DETAIL_LEVELS, type Kit, type KitContext } from "./kit";

/** Jib length, in metres. */
const JIB = 26;

/**
 * The turning top of a crane (plan step 7): the jib, the cab and the counterweight as one group on the mast, which the
 * engine turns slowly while it draws. Its start angle comes from its place, so cranes never turn in step.
 */
function drawTurningTop(
  context: KitContext,
  crane: CranePlan,
  turn: number,
  yellow: Material,
): void {
  const { bag } = context;
  const top = new Group();
  top.position.set(context.east + crane.east, crane.height, context.south + crane.south);
  top.rotation.set(0, turn, 0);
  top.userData.turn = turn;
  const part = (
    material: Material,
    east: number,
    up: number,
    south: number,
    size: [number, number, number],
  ) => {
    const mesh = new Mesh(bag.box, material);
    mesh.position.set(east, up, south);
    mesh.scale.set(...size);
    mesh.castShadow = context.shadows;
    mesh.userData.pick = context.pick;
    top.add(mesh);
  };
  part(yellow, 0, 0, JIB / 2 - 4, [1, 1, JIB]);
  part(bag.plain(bag.palette.board), 0, -2.2, 0, [2.2, 2.2, 2.2]);
  part(bag.plain(bag.palette["board-post"]), 0, -1.2, -6, [2, 1.6, 2.4]);
  context.group.add(top);
  context.spinners?.push(top);
}

/**
 * A tower crane beside a project under construction (a small detail, not a half-built building). Where the camera
 * can come close (strong and normal levels) its top turns slowly; on weak devices it stands still.
 */
export const craneKit: Kit<CranePlan> = {
  name: "crane",
  levels: ALL_LEVELS,
  draw: (context, crane) => {
    const { bag, batches } = context;
    const east = context.east + crane.east;
    const south = context.south + crane.south;
    const yellow = bag.plain(bag.palette.crane, { roughness: 0.6 });
    const pick = { pick: context.pick };
    batches.add(
      "crane-mast",
      bag.box,
      yellow,
      placeMatrix(east, 0, south, 0, 1.4, crane.height, 1.4),
      pick,
    );
    const turn = (east * 0.13) % (Math.PI * 2);
    if (DETAIL_LEVELS.includes(context.quality)) {
      drawTurningTop(context, crane, turn, yellow);
      return;
    }
    const jib = JIB;
    batches.add(
      "crane-jib",
      bag.box,
      yellow,
      placeMatrix(
        east + Math.sin(turn) * (jib / 2 - 4),
        crane.height,
        south + Math.cos(turn) * (jib / 2 - 4),
        turn,
        1,
        1,
        jib,
      ),
      pick,
    );
    batches.add(
      "crane-cab",
      bag.box,
      bag.plain(bag.palette.board),
      placeMatrix(east, crane.height - 2.2, south, turn, 2.2, 2.2, 2.2),
      pick,
    );
    batches.add(
      "crane-weight",
      bag.box,
      bag.plain(bag.palette["board-post"]),
      placeMatrix(
        east - Math.sin(turn) * 6,
        crane.height - 1.2,
        south - Math.cos(turn) * 6,
        turn,
        2,
        1.6,
        2.4,
      ),
      pick,
    );
  },
};

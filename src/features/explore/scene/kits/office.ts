import { Color } from "three";
import { FLOOR_HEIGHT, GROUND_FLOOR_HEIGHT, type TowerPlan } from "../../plan/shape";
import { placeMatrix } from "../batches";
import { DETAIL_LEVELS, type Kit } from "./kit";
import { towerKit } from "./tower";

/** An office tower: the tower kit with a glass curtain, plus thin vertical fins on the front face. */
export const officeKit: Kit<TowerPlan> = {
  name: "office",
  levels: towerKit.levels,
  draw: (context, tower) => {
    towerKit.draw(context, { ...tower, glass: true });
    if (!DETAIL_LEVELS.includes(context.quality)) return;
    const { bag, batches } = context;
    const east = context.east + tower.east;
    const south = context.south + tower.south;
    const height = tower.floors * FLOOR_HEIGHT;
    const fin = bag.plain(new Color().copy(bag.palette.frame), { roughness: 0.5, metalness: 0.4 });
    const fins = Math.max(3, Math.round(tower.width / 3));
    for (let index = 0; index <= fins; index += 1) {
      const across = -tower.width / 2 + (tower.width * index) / fins;
      batches.add(
        "office-fin",
        bag.box,
        fin,
        placeMatrix(
          east + across,
          GROUND_FLOOR_HEIGHT,
          south + tower.depth / 2 + 0.25,
          0,
          0.25,
          height,
          0.5,
        ),
        { pick: { ...context.pick, part: "tower" } },
      );
    }
  },
};

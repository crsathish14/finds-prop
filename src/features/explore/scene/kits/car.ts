import { Color } from "three";
import type { CarPlan } from "../../plan/shape";
import { placeMatrix } from "../batches";
import { DETAIL_LEVELS, type Kit } from "./kit";

/** White, so each copy's own paint shows true. */
const WHITE = new Color(1, 1, 1);

/** A parked car: a body and a glass cabin, painted from the car colours. */
export const carKit: Kit<CarPlan> = {
  name: "car",
  levels: DETAIL_LEVELS,
  draw: (context, car) => {
    const { bag, batches } = context;
    const east = context.east + car.east;
    const south = context.south + car.south;
    const paint = bag.palette.cars[car.colour % bag.palette.cars.length] ?? bag.palette.board;
    batches.add(
      "car-body",
      bag.box,
      bag.plain(WHITE, { roughness: 0.4, metalness: 0.3 }),
      placeMatrix(east, 0.25, south, car.rotation, 1.8, 0.7, 4.2),
      { colour: paint },
    );
    batches.add(
      "car-cabin",
      bag.box,
      bag.plain(bag.palette.frame, { roughness: 0.2, metalness: 0.4 }),
      placeMatrix(east, 0.95, south, car.rotation, 1.6, 0.55, 2.2),
    );
  },
};

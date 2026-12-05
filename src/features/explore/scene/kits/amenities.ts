import type { AmenityKind, AmenityPlan } from "../../plan/amenities";
import { clubhouseKit } from "./clubhouse";
import { courtKit } from "./court";
import type { Kit } from "./kit";
import { playKit } from "./play";
import { poolKit } from "./pool";
import { trackKit } from "./track";

/** The kit that draws each amenity kind (plan step 7); each kit says on which quality levels it draws. */
export const AMENITY_KITS: Readonly<Record<AmenityKind, Kit<AmenityPlan>>> = {
  pool: poolKit,
  clubhouse: clubhouseKit,
  court: courtKit,
  track: trackKit,
  play: playKit,
};

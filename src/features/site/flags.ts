import "server-only";
import { env } from "@/server/env";

/** The feature flags (R-FE-17). All are off unless the environment turns them on. */
export interface FeatureFlags {
  aiSearch: boolean;
  mapView: boolean;
  pgListings: boolean;
  /** Buyer interest (ADR-226): points, the contact setting, the call-back notice and the admin page. */
  buyerInterest: boolean;
  /** Explore in 3D (ADR-235): the /explore page and its "See in 3D" links. */
  explore3d: boolean;
  /** Builder AI fill-in from pasted text (ADR-257): the start screen of the new project page. */
  builderAi: boolean;
}

export function getFeatureFlags(): FeatureFlags {
  return {
    aiSearch: env.FLAG_AI_SEARCH,
    mapView: env.FLAG_MAP_VIEW,
    pgListings: env.FLAG_PG_LISTINGS,
    buyerInterest: env.FLAG_BUYER_INTEREST,
    explore3d: env.FLAG_EXPLORE_3D,
    builderAi: env.FLAG_BUILDER_AI,
  };
}

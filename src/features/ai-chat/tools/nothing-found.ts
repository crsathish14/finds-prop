import "server-only";
import { z } from "zod";
import { AI_NEARBY_AREAS_MAX, AI_WIDEN_RADII_KM } from "@/config/ai";
import { PROPERTY_TYPES, type PropertyType } from "@/config/search-options";
import { localityKey } from "../localities";
import { getLocalityCentre, type CentrePoint } from "../ranking/reads.server";
import type { ProjectStock } from "./listing-projects";
import { distanceKm } from "./near-places";
import type { ToolContext } from "./types";
import { cleanThirdPartyLine } from "./untrusted";

/**
 * What a search that found nothing can honestly offer next (ADR-216 amendment of 13 Dec 2026, AI first-time buyer plan
 * step 2; owner, A5: a real different area first, then a different kind in the asked area; A11: within 15 km; A14: guests
 * too). Code only counts what is listed: the nearby areas that have what was asked, with how many and how far, and the
 * other kinds listed in the asked area, with how many. The words are the model's (the prompt and the tool descriptions);
 * no area or kind is ever named here that has nothing listed. Homes and projects count together, as the one list does
 * (ADR-215).
 */

/** How far the nearby areas reach: the widest circle the search widens to (owner, A11: 15 km). */
export const NEARBY_AREAS_KM = Math.max(...AI_WIDEN_RADII_KM);

export const nearbyAreasShape = z
  .array(
    z.object({
      /** The homes and projects listed there that meet everything asked but the area. */
      count: z.number().int().positive(),
      /** From the asked area's centre to the nearest of them, in kilometres, one decimal. */
      distanceKm: z.number().nonnegative(),
      /** Which of the kinds asked are there (all of them when one kind was asked). */
      propertyTypes: z.array(z.enum(PROPERTY_TYPES)),
      /** The area's name as owners and builders typed it. */
      untrustedText: z.object({ name: z.string() }),
    }),
  )
  .max(AI_NEARBY_AREAS_MAX);

export const otherKindsShape = z
  .array(
    z.object({
      propertyType: z.enum(PROPERTY_TYPES),
      /** The homes and projects of that kind listed in the asked area, for the same buy or rent, at any price or size. */
      count: z.number().int().positive(),
    }),
  )
  .max(PROPERTY_TYPES.length);

export type NearbyAreasOutput = z.infer<typeof nearbyAreasShape>;
export type OtherKindsOutput = z.infer<typeof otherKindsShape>;

/** One more decimal than a customer needs is noise: the distance as the cards write it, to 0.1 km. */
export function roundedKilometres(distance: number | null | undefined): number | null {
  return typeof distance === "number" ? Math.round(distance * 10) / 10 : null;
}

/** Whether a listed locality name is the one asked for: either holds the other, spelling-proof. */
export function sameLocality(asked: string) {
  const wanted = localityKey(asked);
  return (name: string) => {
    const have = localityKey(name);
    return wanted !== "" && have !== "" && (have.includes(wanted) || wanted.includes(have));
  };
}

/** One listing near the asked area, as the grouping needs it. */
export interface NearListing {
  readonly locality: string | null;
  /** Kilometres from the asked area's centre. */
  readonly km: number;
  /** The kinds it is listed under (a home has one; a project may count under several, or none known). */
  readonly kinds: readonly PropertyType[];
}

/** A nearby area, before it is put in the result. `name` is the most used spelling, still raw. */
export interface NearbyArea {
  readonly name: string;
  readonly count: number;
  /** Rounded to 0.1 km. */
  readonly distanceKm: number;
  readonly kinds: readonly PropertyType[];
}

/** Nearest first; at the same rounded distance the bigger count first; then by name, so the order is stable. */
export function compareNearbyAreas(left: NearbyArea, right: NearbyArea): number {
  return (
    left.distanceKm - right.distanceKm ||
    right.count - left.count ||
    left.name.localeCompare(right.name)
  );
}

/**
 * The areas around the asked one, from the listings found within the widest circle: grouped by locality (spelling-proof),
 * each with how many and how far its nearest one is from the centre. The asked area itself, a listing with no locality
 * and anything beyond `NEARBY_AREAS_KM` are left out. Nearest first, at most `AI_NEARBY_AREAS_MAX`. Pure.
 */
export function groupNearbyAreas(
  listings: readonly NearListing[],
  isAsked: (name: string) => boolean,
): NearbyArea[] {
  const groups = new Map<
    string,
    { spellings: Map<string, number>; count: number; km: number; kinds: Set<PropertyType> }
  >();
  for (const listing of listings) {
    const name = listing.locality?.trim() ?? "";
    const key = localityKey(name);
    if (key === "" || !(listing.km <= NEARBY_AREAS_KM) || isAsked(name)) continue;
    const group = groups.get(key) ?? {
      spellings: new Map<string, number>(),
      count: 0,
      km: listing.km,
      kinds: new Set<PropertyType>(),
    };
    group.spellings.set(name, (group.spellings.get(name) ?? 0) + 1);
    group.count += 1;
    group.km = Math.min(group.km, listing.km);
    for (const kind of listing.kinds) group.kinds.add(kind);
    groups.set(key, group);
  }
  return [...groups.values()]
    .map((group) => {
      // The spelling most listings use; the first seen when two are used as often.
      const [name] = [...group.spellings].reduce((best, next) => (next[1] > best[1] ? next : best));
      return {
        name,
        count: group.count,
        distanceKm: roundedKilometres(group.km) ?? 0,
        kinds: PROPERTY_TYPES.filter((kind) => group.kinds.has(kind)),
      };
    })
    .sort(compareNearbyAreas)
    .slice(0, AI_NEARBY_AREAS_MAX);
}

/** The nearby areas as the result gives them: the names cleaned as third-party text, an area left with no name dropped. */
export function nearbyAreasOutput(
  areas: readonly NearbyArea[],
  asked: readonly PropertyType[] | null,
): NearbyAreasOutput {
  return areas.flatMap((area) => {
    const name = cleanThirdPartyLine(area.name, 60);
    if (name === "" || area.count <= 0) return [];
    // One kind asked: it is the kind there. Several: the ones found there, or all asked when none was told apart.
    const kinds =
      asked === null
        ? []
        : area.kinds.length === 0 || asked.length === 1
          ? [...asked]
          : [...area.kinds];
    return [
      {
        count: area.count,
        distanceKm: area.distanceKm,
        propertyTypes: kinds,
        untrustedText: { name },
      },
    ];
  });
}

/**
 * The other kinds with how many each, those with none left out, in the site's order of kinds. Pure.
 */
export function otherKindsOutput(
  counts: readonly { readonly kind: PropertyType; readonly count: number }[],
): OtherKindsOutput {
  return PROPERTY_TYPES.flatMap((kind) => {
    const count = counts
      .filter((entry) => entry.kind === kind)
      .reduce((sum, entry) => sum + entry.count, 0);
    return count > 0 ? [{ propertyType: kind, count }] : [];
  });
}

/** The kinds not asked for: the ones a search that found nothing counts in the asked area. None when any kind was asked. */
export function kindsNotAsked(asked: readonly PropertyType[] | null): PropertyType[] {
  if (asked === null) return [];
  return PROPERTY_TYPES.filter((kind) => !asked.includes(kind));
}

/**
 * The centre of the asked locality (ADR-216): the admin's curated point, else the mean of its live projects' points. A
 * guest's comes from the projects their search already read (the server-only read), never from a table their session
 * may not read; with no stock, a guest gets the curated point only.
 */
export async function centreOf(
  locality: string,
  stock: ProjectStock | null,
  context: ToolContext,
): Promise<CentrePoint | null> {
  const matches = sameLocality(locality);
  if (context.signedIn) return getLocalityCentre(locality, matches);
  const points = (stock?.projects ?? []).flatMap((project) => {
    const point = stock?.pointOf(project) ?? null;
    return point === null ? [] : [{ ...point, locality: project.locality }];
  });
  return getLocalityCentre(locality, matches, points);
}

/** The projects of the stock that `fits` keeps, within the widest circle of the centre, as listings to group. */
export function projectsNear(
  stock: ProjectStock,
  centre: CentrePoint,
  fits: (project: ProjectStock["projects"][number]) => boolean,
  asked: readonly PropertyType[] | null,
): NearListing[] {
  return stock.projects.flatMap((project) => {
    const point = stock.pointOf(project);
    if (point === null || !fits(project)) return [];
    const km = distanceKm(point, centre);
    if (!(km <= NEARBY_AREAS_KM)) return [];
    const kinds = stock.kindsOf(project).filter((kind) => asked === null || asked.includes(kind));
    return [{ locality: project.locality, km, kinds }];
  });
}

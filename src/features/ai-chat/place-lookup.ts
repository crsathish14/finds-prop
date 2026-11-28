import { logger } from "@/server/logger";
import {
  resolvePlace,
  type KnownPlace,
  type PlaceProvider,
  type PlaceResolution,
  type PlaceSuggestion,
} from "@/server/places";
import { closeLocalityMatch } from "./localities";
import { NEAR_PLACES_MAX, distanceKm, type NearPlace } from "./tools/near-places";
import type { PlaceLookup, PlaceLookupResult } from "./tools/place-lookup";

/**
 * The place lookup of the AI chat (ADR-142, `OLA_MAPS_PLAN.md` 4.4): it turns the words the model passed on into
 * a position, on our server, with `resolvePlace` (ADR-131). What comes back is only the position or the reason
 * there is none; the label, the place id and everything else the provider sent stay in this function, so the tool
 * can never hand them to the model. Nothing the provider answered is stored or cached; the only memory is the one customer
 * message's own, so the same words asked twice in a message cost one lookup.
 */

/** What the lookup needs from outside, so a test can give it a fixed list and no network. */
export interface PlaceLookupDeps {
  readonly provider: () => Promise<PlaceProvider>;
  /** The localities that have listings, for the spelling help (our own data, no cost). */
  readonly localities: () => Promise<readonly { name: string }[]>;
}

/** Two suggestions closer than this, in kilometres, are the same place listed twice. */
const SAME_PLACE_KM = 0.2;

/**
 * The places a choice is searched near (owner decisions, 28 Nov 2026): the venues only (a theatre, a hospital, a shop),
 * so an odd match such as "Theatre Road" or "Theatre Colony" is dropped; one place listed twice counts once; when the
 * customer chose a city in the header and some of the places name it, only those; at most `NEAR_PLACES_MAX`. Several
 * areas or streets with no venue are not searched together: the customer is asked which one, as before.
 */
export function placesToSearch(
  suggestions: readonly PlaceSuggestion[],
  city: string | undefined,
): NearPlace[] {
  // Several areas mean the customer named an area that exists more than once: they are asked which one.
  if (suggestions.filter((suggestion) => suggestion.kind === "area").length > 1) return [];
  const venues = suggestions.filter((suggestion) => suggestion.kind === "venue");
  const cityWord = city?.trim().toLowerCase() ?? "";
  const inCity =
    cityWord === ""
      ? venues
      : venues.filter((venue) => `${venue.label} ${venue.detail}`.toLowerCase().includes(cityWord));
  const kept: NearPlace[] = [];
  for (const venue of inCity.length > 0 ? inCity : venues) {
    if (kept.some((place) => distanceKm(place, venue) < SAME_PLACE_KM)) continue;
    kept.push({ name: venue.label, lat: venue.lat, lng: venue.lng });
    if (kept.length === NEAR_PLACES_MAX) break;
  }
  return kept;
}

/**
 * What `resolvePlace` came to, as the tool is told it: no id and no provider text, except the names of several places
 * searched together. Several areas, or venues of which none is in the chosen city, stay a question for the customer.
 */
export function toLookupResult(resolution: PlaceResolution, city?: string): PlaceLookupResult {
  switch (resolution.status) {
    case "found":
      return { status: "found", lat: resolution.place.lat, lng: resolution.place.lng };
    case "choose": {
      const places = placesToSearch(resolution.suggestions, city);
      const [only] = places;
      if (places.length === 1 && only) return { status: "found", lat: only.lat, lng: only.lng };
      return places.length > 1 ? { status: "several", places } : { status: "ambiguous" };
    }
    case "none":
      return { status: "not_found" };
    case "unavailable":
      return { status: "unavailable" };
  }
}

/**
 * The lookup over these dependencies. A failure of any kind is `unavailable`, never a thrown error and never a message:
 * the assistant is told it cannot look the place up, nothing more. The answer for a given text is kept for the life of
 * this lookup only (one customer message), so a model that asks for the same place twice does not pay twice.
 */
export function createPlaceLookup(deps: PlaceLookupDeps): PlaceLookup {
  const answers = new Map<string, Promise<PlaceLookupResult>>();

  const lookUp = async (text: string, city: string | undefined): Promise<PlaceLookupResult> => {
    try {
      const provider = await deps.provider();
      const localities = await deps.localities().catch(() => []);
      const knownPlaces = (typed: string): readonly KnownPlace[] => {
        const close = closeLocalityMatch(localities, typed);
        // Our own spelling of the place, with no position: the provider is asked for that spelling, and the
        // position always comes from it (the locality list holds no coordinates).
        return close === null ? [] : [{ label: close.name, lat: null, lng: null }];
      };
      return toLookupResult(
        await resolvePlace(text, { provider, knownPlaces, several: true }),
        city,
      );
    } catch (failure) {
      logger.warn("ai place lookup failed", {
        route: "ai-chat",
        errorName: failure instanceof Error ? failure.name : typeof failure,
      });
      return { status: "unavailable" };
    }
  };

  return (text, city) => {
    const key = `${text.trim().toLowerCase()}|${city?.trim().toLowerCase() ?? ""}`;
    const known = answers.get(key);
    if (known !== undefined) return known;
    const answer = lookUp(text, city);
    answers.set(key, answer);
    return answer;
  };
}

import {
  BEDROOM_CHOICES,
  PROPERTY_TYPE_WORDS,
  type BedroomChoice,
  type FilterValues,
} from "@/config/search-options";
import { formatPrice, type Translate } from "@/lib/format";
import { listingTypeFor, placeParams, type CuratedLocality } from "./from-card";
import { buildSearchHref } from "./params";
import {
  addressName,
  FILTER_FIELDS,
  SEARCH_FIELDS,
  SEARCH_PATH,
  SHOW_MAX,
  SHOW_STEP,
  type SearchParams,
} from "./schemas";

/**
 * The rules the results page applies between the address and the screen (S4-T04, ADR-042). Pure:
 * no framework, no state, so the same rules are tested without a browser.
 */

/** The fields a search takes with it when a filter changes: how it is sorted, shown and labelled. */
type SearchPatch = Partial<SearchParams>;

/** What the filter rail and sheet hold, read from the address. */
export function filterValuesFromParams(params: SearchParams): FilterValues {
  const bedrooms = (BEDROOM_CHOICES as readonly number[]).includes(params.bhk ?? 0)
    ? (params.bhk as BedroomChoice)
    : null;
  return {
    intent: params.listingType === "sale" ? "buy" : params.listingType === "rent" ? "rent" : "all",
    locality: params.place ?? params.locality ?? null,
    // A place of the address (not a text match) has the point it is searched by.
    point:
      params.place !== undefined && params.lat !== undefined && params.lng !== undefined
        ? { lat: params.lat, lng: params.lng }
        : null,
    // The chosen distance as written; left out while the default is in use (the chips then show 5 km).
    ...(params.radiusKm === undefined ? {} : { radiusKm: params.radiusKm }),
    propertyType: params.propertyType ?? null,
    bedrooms,
    maxBudget: params.maxPrice ?? null,
    sort: params.sort,
  };
}

/**
 * The search the filter values mean. A locality that is one of the curated places becomes that place
 * (its point and radius). A locality with a point (picked from the place search, ADR-136) is that
 * place, searched by its point and the radius the address already has. Any other text is a text match. The budget is dropped while Looking to is
 * All (a sale cap does not cap rents). What the filters do not hold (the keyword, the label and the
 * view) is kept, and "show" starts again, because a changed search starts from its first page.
 */
export function searchFromFilterValues(
  params: SearchParams,
  values: FilterValues,
  curated: readonly CuratedLocality[],
): SearchPatch {
  const next: SearchPatch = { sort: values.sort, view: params.view };
  // The city of the page is not in the filter rail: it stays as it is until its chip is taken off (ADR-264).
  if (params.city !== undefined) next.city = params.city;
  if (params.keyword !== undefined) next.keyword = params.keyword;
  if (params.label !== undefined) next.label = params.label;
  if (params.minPrice !== undefined) next.minPrice = params.minPrice;
  const listingType = listingTypeFor(values.intent);
  if (listingType !== undefined) next.listingType = listingType;
  if (values.locality !== null) {
    const picked = curated.find(
      (place) => place.label.toLowerCase() === (values.locality ?? "").toLowerCase(),
    );
    if (picked) Object.assign(next, placeParams(picked));
    else if (values.point) {
      next.place = values.locality;
      next.lat = values.point.lat;
      next.lng = values.point.lng;
      if (params.radiusKm !== undefined) next.radiusKm = params.radiusKm;
    } else next.locality = values.locality;
  }
  // A distance chip changes the radius of the place being searched; without a place there is no radius.
  const chosenRadius = values.radiusKm ?? null;
  if (
    next.lat !== undefined &&
    chosenRadius !== null &&
    chosenRadius !== (params.radiusKm ?? null)
  ) {
    next.radiusKm = chosenRadius;
  }
  if (values.propertyType !== null) next.propertyType = values.propertyType;
  if (values.bedrooms !== null) next.bhk = values.bedrooms;
  if (values.maxBudget !== null && values.intent !== "all") next.maxPrice = values.maxBudget;
  return next;
}

/** The same search with some fields replaced; "show" starts again unless the patch sets it. */
export function changeSearch(params: SearchParams, patch: SearchPatch): SearchPatch {
  const next: SearchPatch = { ...params, ...patch };
  if (patch.show === undefined) delete next.show;
  return next;
}

/** The search with the quick label set, or taken off when the choice is All. */
export function withLabel(
  params: SearchParams,
  label: "all" | NonNullable<SearchParams["label"]>,
): SearchPatch {
  const next = changeSearch(params, {});
  if (label === "all") delete next.label;
  else next.label = label;
  return next;
}

/** One applied filter, as a chip: an id to take it off by, and the words. */
export type AppliedFilter = {
  id: "city" | "place" | "propertyType" | "bhk" | "maxPrice" | "keyword";
  label: string;
};

/**
 * The applied filters in the UX order: city (only when the address names one, ADR-264), place, kind of property,
 * bedrooms, budget, then the keyword. `cityName` is the name of the city the page checked the key against.
 */
export function appliedFilters(
  params: SearchParams,
  translate: Translate,
  locale: string,
  cityName?: string,
): AppliedFilter[] {
  const chips: AppliedFilter[] = [];
  if (params.city !== undefined && cityName !== undefined) {
    chips.push({ id: "city", label: translate("results.cityChip", { city: cityName }) });
  }
  const place = params.place ?? params.locality;
  if (place !== undefined) chips.push({ id: "place", label: place });
  if (params.propertyType !== undefined) {
    chips.push({ id: "propertyType", label: translate(PROPERTY_TYPE_WORDS[params.propertyType]) });
  }
  if (params.bhk !== undefined) {
    chips.push({ id: "bhk", label: translate("property.bhk", { count: params.bhk }) });
  }
  if (params.maxPrice !== undefined) {
    chips.push({
      id: "maxPrice",
      label: translate("domain.searchCard.budget.upTo", {
        amount: formatPrice(translate, locale, params.maxPrice),
      }),
    });
  }
  if (params.keyword !== undefined) {
    chips.push({ id: "keyword", label: translate("results.keyword", { keyword: params.keyword }) });
  }
  return chips;
}

/** The search without one filter. Taking the place off takes its point and radius too. */
export function withoutFilter(params: SearchParams, id: string): SearchPatch {
  const next: SearchPatch = { ...params };
  delete next.show;
  switch (id) {
    case "city":
      delete next.city;
      break;
    case "place":
      delete next.place;
      delete next.locality;
      delete next.lat;
      delete next.lng;
      delete next.radiusKm;
      break;
    case "propertyType":
      delete next.propertyType;
      break;
    case "bhk":
      delete next.bhk;
      break;
    case "maxPrice":
      delete next.maxPrice;
      break;
    case "keyword":
      delete next.keyword;
      break;
  }
  return next;
}

/** True when the search holds any filter at all (Clear all and the empty state depend on it). */
export function hasFilters(params: SearchParams): boolean {
  return FILTER_FIELDS.some((field) => params[field] !== undefined);
}

/** What "Show more" asks for: 12 more homes, never above the cap. */
export function nextShow(show: number): number {
  return Math.min(SHOW_MAX, show + SHOW_STEP);
}

/** True when "Show more" has reached the cap and the button becomes "Refine your search". */
export function atShowLimit(show: number): boolean {
  return show >= SHOW_MAX;
}

/** The words for each kind of property in the heading, as literal keys so the messages check sees them. */
const KIND_WORDS = {
  any: "results.kind.any",
  apartment: "results.kind.apartment",
  villa: "results.kind.villa",
  house: "results.kind.house",
  plot: "results.kind.plot",
  commercial: "results.kind.commercial",
} as const;

/** The heading for each Looking to, one whole message each so no message is only variables. */
const TITLE_WORDS = {
  any: "results.title.any",
  sale: "results.title.sale",
  rent: "results.title.rent",
} as const;

/**
 * The heading of the page: "Apartments for sale in Velachery". The place is the part set in copper;
 * without one the heading has no emphasis. With nothing chosen it reads "Homes for resale and rent".
 */
export function resultsHeading(
  params: SearchParams,
  translate: Translate,
  cityName?: string,
): { title: string; emphasis?: string } {
  const base = translate(TITLE_WORDS[params.listingType ?? "any"], {
    kind: translate(KIND_WORDS[params.propertyType ?? "any"]),
  });
  // A city alone names the page when no place is picked ("Apartments for sale in Chennai"); a place is narrower and wins.
  const place = resultsPlace(params, cityName);
  if (place === undefined) return { title: base };
  return { title: translate("results.title.inPlace", { base, place }), emphasis: place };
}

/**
 * What the results page says about itself (FR-PUB-14): a title and a description that follow the
 * search, so each search has its own. With no filter the title is the plain "Resale and rent". With filters
 * it is the heading ("Apartments for sale in Velachery"), followed by the filters the heading does not
 * already say (bedrooms, budget, keyword).
 */
export function resultsMeta(
  params: SearchParams,
  translate: Translate,
  locale: string,
  cityName?: string,
): { title: string; description: string } {
  const heading = resultsHeading(params, translate, cityName).title;
  const extras = appliedFilters(params, translate, locale)
    .filter((chip) => chip.id === "bhk" || chip.id === "maxPrice" || chip.id === "keyword")
    .map((chip) => chip.label);
  const full =
    extras.length === 0
      ? heading
      : translate("results.meta.titleFiltered", { heading, filters: extras.join(", ") });
  return {
    title: hasFilters(params) ? full : translate("results.metaTitle"),
    description: hasFilters(params)
      ? translate("results.meta.description", { title: full })
      : translate("results.meta.descriptionAll"),
  };
}

/** The place the results are about, for the count line and the breadcrumb: the picked place, else the city of the address. */
export function resultsPlace(params: SearchParams, cityName?: string): string | undefined {
  return params.place ?? params.locality ?? (params.city === undefined ? undefined : cityName);
}

/**
 * Where the visitor should be if the address is not the canonical one: alphabetical, defaults left
 * out, invalid values gone (frontend.md 6.1 rule 1 and 2). Only the parameters of the contract are
 * compared, so an address with extras (a campaign tag, say) is left alone. Returns the canonical
 * address, or null when the address already is it.
 */
export function canonicalRedirect(
  raw: Record<string, string | readonly string[] | undefined>,
  params: SearchParams,
): string | null {
  const known = new Set(SEARCH_FIELDS.map((field) => addressName(field)));
  // In the order the address has them, so an address with its parameters in another order is sent to
  // the alphabetical one (rule 2): one search, one address.
  const given = new URLSearchParams();
  for (const [name, value] of Object.entries(raw)) {
    if (!known.has(name)) continue;
    const first = typeof value === "string" ? value : value?.[0];
    if (typeof first === "string") given.set(name, first);
  }
  const canonical = buildSearchHref(params);
  const givenText = given.toString();
  const href = givenText === "" ? SEARCH_PATH : `${SEARCH_PATH}?${givenText}`;
  return href === canonical ? null : canonical;
}

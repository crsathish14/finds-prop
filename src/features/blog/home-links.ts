import { PROPERTY_TYPES, type PropertyType } from "@/config/search-options";
import type { Translate } from "@/lib/format";
import { buildSearchHref, resultsHeading, type SearchParams } from "@/features/search";

/** The kinds offered next to Buy and Rent when an article names a city but no property type. */
const KINDS_WITHOUT_TYPE = [
  "apartment",
  "villa",
  "plot",
] as const satisfies readonly PropertyType[];

/**
 * The searches an article's "Find homes in {city}" card links to (ADR-264). They open the results page filtered to the
 * article's city, and to its property type when the admin set one.
 * - With a type ("Apartments in Chennai"): that kind for resale and rent, for sale and for rent.
 * - Without one: homes for sale, homes for rent, then the three kinds the search card offers most (apartments, villas,
 *   plots), each in the city.
 * The words are the results page's own heading for the same search, so the link says what the page will say.
 */
export function homeLinksFor(
  article: { cityKey: string; propertyType: string | null },
  cityName: string,
  translate: Translate,
): { label: string; href: string }[] {
  // The column holds one of the search page's kinds (a check constraint); anything else counts as "no type".
  const kind = PROPERTY_TYPES.find((type) => type === article.propertyType);
  const searches: Partial<SearchParams>[] =
    kind === undefined
      ? [
          { listingType: "sale" },
          { listingType: "rent" },
          ...KINDS_WITHOUT_TYPE.map((propertyType) => ({ propertyType })),
        ]
      : [
          { propertyType: kind },
          { propertyType: kind, listingType: "sale" },
          { propertyType: kind, listingType: "rent" },
        ];
  return searches.map((search) => {
    const params = { city: article.cityKey, ...search };
    return {
      label: resultsHeading(
        { sort: "newest", show: 12, view: "grid", ...params },
        translate,
        cityName,
      ).title,
      href: buildSearchHref(params),
    };
  });
}

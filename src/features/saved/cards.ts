import type { ProjectCardData } from "@/components/domain/project-card";
import type { PropertyCardData } from "@/components/domain/property-card";
import { PROPERTY_TYPE_WORDS } from "@/config/search-options";
import { LISTING_BUCKET, publicStorageUrl } from "@/features/home";
import { toProjectCard, type ProjectData } from "@/features/projects";
import type { PropertyData } from "@/features/property";
import { formatListedAgo, type Translate } from "@/lib/format";
import type { ProjectPrimeRules } from "@/lib/project-prime";

export type SavedCardContext = {
  translate: Translate;
  /** The address of the Supabase project (the public environment value). */
  supabaseUrl: string;
};

/**
 * A saved home as the property card takes it: the same card a results page draws, so the dashboard
 * looks like the search. The save control is given by the page, not by this data.
 */
export function toSavedCard(home: PropertyData, context: SavedCardContext): PropertyCardData {
  const cover = home.photos[0];
  return {
    href: `/resale-and-rent/${home.slug}-${home.shortId}`,
    title: home.title,
    locality: home.locality ?? "",
    city: home.city ?? "",
    rupees: home.price,
    listingType: home.listingType,
    bedrooms: home.bedrooms,
    bathrooms: home.bathrooms,
    areaSqft: home.areaSqft,
    label: home.label,
    ...(home.ageDays === null
      ? {}
      : { listedAgo: formatListedAgo(context.translate, home.ageDays) }),
    typeLabel: context.translate(PROPERTY_TYPE_WORDS[home.propertyType]),
    cover: cover
      ? {
          src: publicStorageUrl(context.supabaseUrl, LISTING_BUCKET, cover.path),
          alt: cover.alt ?? "",
        }
      : null,
  };
}

/**
 * A saved project as the project card takes it (ADR-227): the same card the projects page draws. The Prime badge
 * comes from the admin's current Prime amounts (ADR-208), which the page reads from the site settings.
 */
export function toSavedProjectCard(
  project: ProjectData,
  supabaseUrl: string,
  primeRules: ProjectPrimeRules,
): ProjectCardData {
  return toProjectCard(
    {
      slug: project.slug,
      name: project.name,
      developerName: project.developer.name,
      status: project.status,
      offerType: project.offerType,
      saleType: project.saleType,
      price: project.price,
      priceType: project.priceType,
      bhkOptions: project.bhkOptions,
      locality: project.locality,
      coverPath: project.images[0] ?? null,
      featured: project.featured,
    },
    supabaseUrl,
    primeRules,
  );
}

import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { PropertyCard } from "@/components/domain/property-card";
import { FeaturedProjectCard } from "@/components/domain/featured-project-card";
import { ProjectCard } from "@/components/domain/project-card";
import { SponsorTracker } from "@/components/layout/sponsor-tracker.client";
import { MetaSearch } from "@/features/analytics";
import { getCityByKey, getSelectedCity } from "@/features/cities";
import { CompareCardToggle } from "@/features/compare";
import { SaveHomeButton, SaveProjectButton } from "@/features/saved";
import { toPropertyCard } from "@/features/home";
import {
  getResaleProjects,
  mergeListings,
  type ProjectListItem,
  toProjectCard,
} from "@/features/projects";
import {
  canonicalRedirect,
  canonicalSearchHref,
  getSearchResults,
  NEARBY_RADIUS_KM,
  nearbyHomesToShow,
  nearbySearchParams,
  parseSearchParams,
  ResultsScreen,
  resultsMeta,
  type ListingRow,
  searchRadiusKm,
  type SearchParams,
  wantsNearby,
} from "@/features/search";
import { isSignedOut, LoginWallScreen, loginWallMetadata } from "@/features/login-wall";
import { pageMetadata } from "@/features/seo";
import { getFeatureFlags, getSiteSettings, getTranslate, SearchLinks } from "@/features/site";
import { getFeaturedProject, trackSponsorEvent } from "@/features/sponsored";
import { publicEnv } from "@/lib/public-env";
import { RESULTS_SPONSOR_AFTER } from "@/lib/sponsors";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * Each search has its own title and description, and one canonical address: its filters, without the
 * sort, the number shown or the view (FR-PUB-14).
 */
export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const raw = await searchParams;
  const [settings, translate, locale] = await Promise.all([
    getSiteSettings(),
    getTranslate(),
    getLocale(),
  ]);
  // A visitor who is not signed in gets one generic, unindexed title, whatever the filters say.
  if (await isSignedOut()) return loginWallMetadata(translate);
  const parsed = parseSearchParams(raw, { bounds: settings.region.bounds });
  const addressCity = parsed.city === undefined ? null : await getCityByKey(parsed.city);
  const params = withCityOf(parsed, addressCity);
  const { title, description } = resultsMeta(params, translate, locale, addressCity?.name);
  return pageMetadata({
    title,
    description,
    path: canonicalSearchHref(params),
    siteName: translate("meta.title"),
  });
}

/** The search without its city when the city is not a real one. */
function withCityOf(params: SearchParams, found: { key: string } | null): SearchParams {
  if (params.city === undefined || found !== null) return params;
  const rest: SearchParams = { ...params };
  delete rest.city;
  return rest;
}

/** The first cards are above the fold on every width, so their pictures load at once. */
const PRIORITY_CARDS = 3;

/**
 * The results page (S4-T04, ADR-042). The address is the search (frontend.md 6.1): it is read with
 * the rules of the contract, a hand-edited address is sent to its canonical form, one page of homes
 * is read through `search_properties()`, and the screen draws what it is given. Reading the address
 * makes the page dynamic, so `loading.tsx` stands in while it is on its way. With a place and fewer
 * than NEARBY_THRESHOLD homes in its circle, the same filters are read once more in the 15 km circle,
 * nearest first, for the "Also near" section (ADR-137); the headline count and the list stay the
 * circle's own (FR-GEO-03). The resales and projects for rent of builders and agents are in the same list (ADR-277):
 * read beside the homes, narrowed by the same filters and merged in the search's order, with one count and one "Show
 * more". They follow the homes' city rule, the city of the address or every city; "Also near" stays homes only.
 */
export default async function PropertiesPage({ searchParams }: PageProps) {
  const raw = await searchParams;
  const settings = await getSiteSettings();
  const parsed = parseSearchParams(raw, { bounds: settings.region.bounds });
  // A city in the address must be a real one (ADR-264); a made-up key is dropped and the address made canonical.
  const addressCity = parsed.city === undefined ? null : await getCityByKey(parsed.city);
  const params = withCityOf(parsed, addressCity);
  const canonical = canonicalRedirect(raw, params);
  if (canonical !== null) redirect(canonical);

  // The list is for signed-in visitors (ADR-171): a visitor who is not signed in gets the wall and no read at
  // all. The phone sign-in is inside the wall, and after the code this same page, with this same search, draws
  // the list.
  if (await isSignedOut()) {
    // The search links sit below the sign-in screen: a guest sees them too.
    return (
      <>
        <main id="main" className="flex-1 bg-canvas-sunken">
          <LoginWallScreen kind="properties" siteKey={publicEnv.NEXT_PUBLIC_TURNSTILE_SITE_KEY} />
        </main>
        <SearchLinks page="propertyList" />
      </>
    );
  }

  // The page's city, for the Featured card and analytics: the one in the address when it has one, else the
  // visitor's own (the header picker's cookie). The address's city is used for this page only: no cookie is set, the
  // picker keeps the visitor's choice (ADR-264).
  const city = addressCity ?? (await getSelectedCity());
  const [results, translate, projects] = await Promise.all([
    getSearchResults(params),
    getTranslate(),
    getResaleProjects(params, {
      primeRules: settings.project_prime,
      radiusKm: searchRadiusKm(params),
    }),
  ]);
  const flags = getFeatureFlags();
  const context = { translate, supabaseUrl: publicEnv.NEXT_PUBLIC_SUPABASE_URL };
  const homes = results.status === "ok" ? results.homes : [];
  // One list of homes and projects (ADR-277). A failed read of the homes shows the failure, not projects alone.
  const listed = results.status === "ok" ? mergeListings(homes, projects, params, params.show) : [];
  const total = results.status === "ok" ? results.total + projects.length : 0;
  // The Featured project card after the sixth card (ADR-192): a project of a builder or agent the admin picked, the
  // searched area first, a different one on each visit. Only when one can show: no empty row, no gap (FR-PUB-03).
  const featured =
    listed.length >= RESULTS_SPONSOR_AFTER
      ? await getFeaturedProject({
          cityKey: city.key,
          area: params.locality ?? params.place,
        })
      : null;
  const withBanner = (cards: ReactNode[]): ReactNode[] =>
    featured
      ? [
          ...cards.slice(0, RESULTS_SPONSOR_AFTER),
          <SponsorTracker
            key="sponsor"
            className="col-span-full"
            slot="results"
            sponsorKey={featured.builderId}
            record={trackSponsorEvent}
          >
            <FeaturedProjectCard project={featured} />
          </SponsorTracker>,
          ...cards.slice(RESULTS_SPONSOR_AFTER),
        ]
      : cards;

  // The wider read only for a place search whose circle holds few homes; a failure of it draws nothing.
  const wide =
    results.status === "ok" && wantsNearby(params, results.total)
      ? await getSearchResults(nearbySearchParams(params))
      : null;
  const nearbyHomes =
    wide?.status === "ok"
      ? nearbyHomesToShow({ main: homes, wide: wide.homes, radiusKm: searchRadiusKm(params) })
      : [];

  const card = (home: ListingRow, priority: boolean) => {
    const property = toPropertyCard(home, context);
    return (
      <PropertyCard
        key={home.short_id}
        property={property}
        layout={params.view}
        priority={priority}
        save={<SaveHomeButton shortId={home.short_id} />}
        compare={
          <CompareCardToggle
            shortId={home.short_id}
            title={home.title}
            cover={property.cover?.src ?? null}
          />
        }
      />
    );
  };

  // A project card keeps Save; it has no Compare.
  const projectCard = (project: ProjectListItem, priority: boolean) => (
    <ProjectCard
      key={project.slug}
      project={toProjectCard(project, publicEnv.NEXT_PUBLIC_SUPABASE_URL, settings.project_prime)}
      layout={params.view}
      priority={priority}
      save={<SaveProjectButton slug={project.slug} />}
    />
  );

  return (
    <>
      <main id="main" className="flex-1 bg-canvas-sunken">
        {/* Meta `Search` (ADR-244): only the values picked from lists and the header's city, never the keyword or a typed place. */}
        <MetaSearch
          type="property"
          city={city.name}
          listingType={params.listingType}
          propertyType={params.propertyType}
          bhk={params.bhk}
          minPrice={params.minPrice}
          maxPrice={params.maxPrice}
        />
        <ResultsScreen
          params={params}
          cityName={addressCity?.name}
          status={results.status}
          total={total}
          shown={listed.length}
          localities={settings.homepage.localities}
          regionName={settings.region.name}
          describeHref={flags.aiSearch ? "/ai-search" : undefined}
          cards={withBanner(
            listed.map((item, index) =>
              item.kind === "home"
                ? card(item.home, index < PRIORITY_CARDS)
                : projectCard(item.project, index < PRIORITY_CARDS),
            ),
          )}
          nearby={
            nearbyHomes.length === 0
              ? undefined
              : {
                  count: nearbyHomes.length,
                  radiusKm: NEARBY_RADIUS_KM,
                  cards: nearbyHomes.map((home) => card(home, false)),
                }
          }
        />
      </main>
      <SearchLinks page="propertyList" />
    </>
  );
}

import type { Metadata } from "next";
import { connection } from "next/server";
import { FeaturedProjectCard } from "@/components/domain/featured-project-card";
import { SponsorTracker } from "@/components/layout/sponsor-tracker.client";
import { ProjectCard } from "@/components/domain/project-card";
import { MetaSearch } from "@/features/analytics";
import { isSignedOut, LoginWallScreen, loginWallMetadata } from "@/features/login-wall";
import {
  filterProjects,
  getProjectKinds,
  getProjects,
  parseProjectFilters,
  projectBuilderOptions,
  projectFiltersNeedKinds,
  PROJECTS_PATH,
  ProjectsNavigationProvider,
  ProjectsNoMatch,
  ProjectsRail,
  ProjectsScreen,
  ProjectsToolbar,
  toProjectCard,
  type ProjectFilterInput,
  withKnownBuilders,
} from "@/features/projects";
import { PlaceBox } from "@/features/search";
import { getSelectedCity } from "@/features/cities";
import { pageMetadata } from "@/features/seo";
import { getSiteSettings, getTranslate, SearchLinks } from "@/features/site";
import { SaveProjectButton } from "@/features/saved";
import { getFeaturedProject, trackSponsorEvent } from "@/features/sponsored";
import { CITY_ZONES } from "@/config/zones";
import { publicEnv } from "@/lib/public-env";
import { RESULTS_SPONSOR_AFTER } from "@/lib/sponsors";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslate();
  if (await isSignedOut()) return loginWallMetadata(translate);
  return pageMetadata({
    title: translate("projects.list.metaTitle"),
    description: translate("projects.list.metaDescription"),
    path: PROJECTS_PATH,
    siteName: translate("meta.title"),
  });
}

/** The first cards are above the fold on every width, so their pictures load at once. */
const PRIORITY_CARDS = 3;

/**
 * The projects page (S4-T09, ADR-046): the approved and published projects as cards, featured first. New projects
 * only (ADR-277): resales and projects for rent are on Resale and rent, and the database leaves them out before the
 * list's limit.
 * The page asks for the request first, so a failed read is never baked into the page ahead of time:
 * every visit reads through the cache (minutes), and `loading.tsx` stands in while it is on its way.
 */
export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<ProjectFilterInput>;
}) {
  await connection();
  // The list is for signed-in visitors (ADR-171): anyone else gets the wall and no read at all.
  if (await isSignedOut()) {
    // The search links sit below the sign-in screen: a guest sees them too.
    return (
      <>
        <main id="main" className="flex-1">
          <LoginWallScreen kind="projects" siteKey={publicEnv.NEXT_PUBLIC_TURNSTILE_SITE_KEY} />
        </main>
        <SearchLinks page="projectList" />
      </>
    );
  }
  const parsed = parseProjectFilters(await searchParams);
  const city = await getSelectedCity();
  const [list, settings] = await Promise.all([getProjects(city.key, "new"), getSiteSettings()]);
  const everyProject = list.status === "ok" ? list.projects : [];
  // Only builders that have projects in this city are offered, so a builder in the address that has none here is dropped.
  const choices = { builders: projectBuilderOptions(everyProject) };
  const filters = withKnownBuilders(parsed, choices.builders);
  // Kind, sizes and dates are read only when a filter or the sort needs them (WEB-BL-019).
  const extras = projectFiltersNeedKinds(filters)
    ? await getProjectKinds(everyProject.map((project) => project.slug))
    : new Map();
  const projects = filterProjects(everyProject, filters, {
    extras,
    zones: CITY_ZONES,
    cityKey: city.key,
  });
  // The Featured project card after the sixth project (ADR-192), only when one can show: no empty row, no gap.
  const featured =
    projects.length >= RESULTS_SPONSOR_AFTER
      ? await getFeaturedProject({ cityKey: city.key, area: filters.locality, market: "new" })
      : null;
  const cards = projects.map((project, index) => (
    <ProjectCard
      key={project.slug}
      project={toProjectCard(project, publicEnv.NEXT_PUBLIC_SUPABASE_URL, settings.project_prime)}
      priority={index < PRIORITY_CARDS}
      save={<SaveProjectButton slug={project.slug} />}
    />
  ));
  return (
    <>
      <main id="main" className="flex-1">
        <MetaSearch type="project" city={city.name} />
        <ProjectsNavigationProvider filters={filters} placeBox={PlaceBox}>
          <ProjectsScreen
            status={list.status}
            regionName={settings.region.name}
            browseHref="/resale-and-rent"
            {...(everyProject.length === 0
              ? {}
              : {
                  rail: <ProjectsRail choices={choices} />,
                  toolbar: <ProjectsToolbar choices={choices} count={projects.length} />,
                  noMatch: <ProjectsNoMatch />,
                })}
            cards={
              featured
                ? [
                    ...cards.slice(0, RESULTS_SPONSOR_AFTER),
                    <SponsorTracker
                      key="featured"
                      className="col-span-full"
                      slot="results"
                      sponsorKey={featured.builderId}
                      record={trackSponsorEvent}
                    >
                      <FeaturedProjectCard project={featured} />
                    </SponsorTracker>,
                    ...cards.slice(RESULTS_SPONSOR_AFTER),
                  ]
                : cards
            }
          />
        </ProjectsNavigationProvider>
      </main>
      <SearchLinks page="projectList" />
    </>
  );
}

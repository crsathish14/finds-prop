import { DeveloperCard } from "@/components/domain/developer-card";
import { HomeSection } from "@/components/domain/home-section";
import { ProjectCard } from "@/components/domain/project-card";
import { PropertyCard } from "@/components/domain/property-card";
import { ScrollRow } from "@/components/domain/scroll-row";
import { SectionGrid } from "@/components/domain/section-grid";
import { SectionHead } from "@/components/domain/section-head";
import { Link } from "@/components/ui/link";
import { CompareCardToggle } from "@/features/compare";
import { toProjectCard } from "@/features/projects";
import { buildSearchHref } from "@/features/search";
import { SaveHomeButton, SaveProjectButton } from "@/features/saved";
import { getSiteSettings, getTranslate } from "@/features/site";
import { publicEnv } from "@/lib/public-env";
import { toDeveloperCard, toPropertyCard, type CardContext } from "./cards";
import { mixHomesAndProjects, type HomeEntry } from "./mix";
import type { ListingRow } from "./schemas";
import {
  getFeaturedHomes,
  getNewLaunchDevelopers,
  getNewestHomes,
  getNewestProjects,
  getStarProjects,
} from "./queries";

/** One home as a card, with the Compare checkbox joined to the visitor's selection (S4-T02). */
function HomeCard({ home, context }: { home: ListingRow; context: CardContext }) {
  const property = toPropertyCard(home, context);
  return (
    <PropertyCard
      property={property}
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
}

/** How many cards the Newest row keeps once homes and projects are mixed. */
const NEWEST_COUNT = 8;

/** One card of the mixed Newest row: a home keeps Save and Compare; a project has Save only. */
function EntryCard({
  entry,
  context,
  primeRules,
}: {
  entry: HomeEntry;
  context: CardContext;
  primeRules: Parameters<typeof toProjectCard>[2];
}) {
  if (entry.kind === "home") return <HomeCard home={entry.home} context={context} />;
  return (
    <ProjectCard
      project={toProjectCard(entry.project, context.supabaseUrl, primeRules)}
      save={<SaveProjectButton slug={entry.project.slug} />}
    />
  );
}

function entryKey(entry: HomeEntry): string {
  return entry.kind === "home" ? `home-${entry.home.short_id}` : `project-${entry.project.slug}`;
}

/** The ids that name each section by its heading. */
const FEATURED_TITLE = "home-featured-title";
const NEW_LAUNCHES_TITLE = "home-new-launches-title";
const NEWEST_TITLE = "home-newest-title";
const STAR_TITLE = "home-star-of-month-title";

/** Where "See all projects" leads. */
const PROJECTS_PATH = "/projects";

/**
 * "Resale and rent": the featured approved homes only (6 at most, newest first, as the database gives them), each a property card
 * with Save and Compare. Featured projects are not mixed in here (they have their own section). Without any home the section
 * is not drawn, so no gap is left (FR-PUB-05).
 */
export async function FeaturedSection({ cityKey }: { cityKey?: string } = {}) {
  const homes = await getFeaturedHomes(cityKey);
  if (homes.length === 0) return null;
  const translate = await getTranslate();
  const context = { translate, supabaseUrl: publicEnv.NEXT_PUBLIC_SUPABASE_URL };
  return (
    <HomeSection labelledBy={FEATURED_TITLE} spacing="tight">
      <SectionHead
        id={FEATURED_TITLE}
        title={translate("home.featured.title")}
        action={
          <Link href={buildSearchHref({ label: "featured" })} variant="arrow">
            {translate("home.featured.viewAll")}
          </Link>
        }
      />
      <SectionGrid variant="cards">
        {homes.map((home) => (
          <HomeCard key={home.short_id} home={home} context={context} />
        ))}
      </SectionGrid>
    </HomeSection>
  );
}

/**
 * "Top developers": up to ten developers the super admin chose (in that order), or, until one is chosen, three
 * picked by the site, each with approved, published projects, on the darker band. It has no switch of its own:
 * it appears when there is a developer to show (BR-42, BR-94).
 */
export async function NewLaunchesSection({
  cityKey,
  exploreHref,
}: {
  cityKey?: string;
  /** "See in 3D" (ADR-235): /explore, only while FLAG_EXPLORE_3D is on. */
  exploreHref?: string | undefined;
} = {}) {
  const [settings, translate] = await Promise.all([getSiteSettings(), getTranslate()]);
  const developers = await getNewLaunchDevelopers(settings.top_developers.builderIds, cityKey);
  if (developers.length === 0) return null;
  return (
    <HomeSection labelledBy={NEW_LAUNCHES_TITLE} tone="band">
      <SectionHead
        id={NEW_LAUNCHES_TITLE}
        title={translate("home.newLaunches.title")}
        description={translate("home.newLaunches.description")}
        action={
          exploreHref ? (
            <div className="flex flex-wrap gap-x-6">
              <Link href={exploreHref} variant="arrow">
                {translate("explore3d.seeIn3d")}
              </Link>
              <Link href={PROJECTS_PATH} variant="arrow">
                {translate("home.newLaunches.seeAll")}
              </Link>
            </div>
          ) : (
            <Link href={PROJECTS_PATH} variant="arrow">
              {translate("home.newLaunches.seeAll")}
            </Link>
          )
        }
      />
      <SectionGrid variant="cards">
        {developers.map((developer, index) => (
          <DeveloperCard
            key={developer.builderId}
            developer={toDeveloperCard(developer, index, publicEnv.NEXT_PUBLIC_SUPABASE_URL)}
          />
        ))}
      </SectionGrid>
    </HomeSection>
  );
}

/**
 * "Newest on findsprop": the newest approved homes and live projects, mixed, newest first (8 at most), in a row that
 * scrolls sideways. It has no switch of its own: it appears when there is a card to show (ADR-232).
 */
export async function NewestSection({
  brandName,
  cityKey,
}: {
  brandName: string;
  cityKey?: string;
}) {
  const [homes, projects] = await Promise.all([
    getNewestHomes(cityKey),
    getNewestProjects(cityKey),
  ]);
  const entries = mixHomesAndProjects(homes, projects, NEWEST_COUNT);
  if (entries.length === 0) return null;
  const [translate, settings] = await Promise.all([getTranslate(), getSiteSettings()]);
  const context = { translate, supabaseUrl: publicEnv.NEXT_PUBLIC_SUPABASE_URL };
  return (
    <HomeSection labelledBy={NEWEST_TITLE} spacing="tight">
      <ScrollRow
        id={NEWEST_TITLE}
        title={translate("home.newest.title", { brandName })}
        label={translate("home.newest.label")}
      >
        {entries.map((entry) => (
          <EntryCard
            key={entryKey(entry)}
            entry={entry}
            context={context}
            primeRules={settings.project_prime}
          />
        ))}
      </ScrollRow>
    </HomeSection>
  );
}

/** The name of the current month in English, in India time (the section's title says "Star of December"). */
function monthNameInIndia(): string {
  return new Intl.DateTimeFormat("en-IN", { month: "long", timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );
}

/**
 * "Star of {month}": every featured project (12 at most, newest first) as project cards in a row that scrolls sideways.
 * It has no switch of its own and no description line: it appears whenever a featured project exists, like Newest, and is left
 * out whole when there is none, so no gap is left. A project card has the Save heart but no Compare here. The month is read from the clock
 * after the visitor's city cookie (the page reads it first, behind its own Suspense), so the section is dynamic and never
 * prerendered with a stale month.
 */
export async function StarOfMonthSection({ cityKey }: { cityKey?: string } = {}) {
  const projects = await getStarProjects(cityKey);
  if (projects.length === 0) return null;
  const [translate, settings] = await Promise.all([getTranslate(), getSiteSettings()]);
  return (
    <HomeSection labelledBy={STAR_TITLE} spacing="tight">
      <ScrollRow
        id={STAR_TITLE}
        title={translate("home.starOfMonth.title", { month: monthNameInIndia() })}
        label={translate("home.starOfMonth.label")}
      >
        {projects.map((project) => (
          <ProjectCard
            key={project.item.slug}
            project={toProjectCard(
              project.item,
              publicEnv.NEXT_PUBLIC_SUPABASE_URL,
              settings.project_prime,
            )}
            save={<SaveProjectButton slug={project.item.slug} />}
          />
        ))}
      </ScrollRow>
    </HomeSection>
  );
}

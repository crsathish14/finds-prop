import type { ReactNode } from "react";
import { ProjectCard } from "@/components/domain/project-card";
import { PropertyCard } from "@/components/domain/property-card";
import { SectionGrid } from "@/components/domain/section-grid";
import { getSiteSettings, getTranslate } from "@/features/site";
import { publicEnv } from "@/lib/public-env";
import { toSavedCard, toSavedProjectCard } from "./cards";
import { SaveHomeButton, SaveProjectButton } from "./save-home.client";
import { savedListings } from "./queries";

/** The first saved homes are above the fold, so their pictures load at once. */
const PRIORITY_CARDS = 3;

/**
 * The Saved tab of the dashboard (S5-T01): the visitor's saved homes and projects in one list, newest saved first
 * (ADR-227: for a customer a project is a home, so there are no headings), as the search draws them, each with its
 * heart to remove it. With none that the database still shows, the tab shows its empty state (the fallback the page
 * gives). A failed read throws, so the account's error page shows it.
 */
export async function SavedTab({ fallback }: { fallback: ReactNode }) {
  const [listings, translate, settings] = await Promise.all([
    savedListings(),
    getTranslate(),
    getSiteSettings(),
  ]);
  if (listings.length === 0) return fallback;
  const supabaseUrl = publicEnv.NEXT_PUBLIC_SUPABASE_URL;
  return (
    <section aria-label={translate("account.dashboard.tabs.saved")}>
      <SectionGrid variant="cards">
        {listings.map((listing, index) =>
          listing.kind === "home" ? (
            <PropertyCard
              key={listing.id}
              property={toSavedCard(listing.home, { translate, supabaseUrl })}
              priority={index < PRIORITY_CARDS}
              save={<SaveHomeButton shortId={listing.home.shortId} />}
            />
          ) : (
            <ProjectCard
              key={listing.id}
              project={toSavedProjectCard(listing.project, supabaseUrl, settings.project_prime)}
              priority={index < PRIORITY_CARDS}
              save={<SaveProjectButton slug={listing.project.slug} />}
            />
          ),
        )}
      </SectionGrid>
    </section>
  );
}

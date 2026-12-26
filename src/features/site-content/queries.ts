import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  CAREERS_PAGE_STARTING_WORDS,
  buildFooter,
  buildHeader,
  buildHero,
  getCurrentYear,
  getFeatureFlags,
  getTranslate,
  mergeSiteSettings,
  toSponsorStyle,
  type SiteSettings,
} from "@/features/site";
import { getProjects } from "@/features/projects";
import { publicEnv } from "@/lib/public-env";
import type { SponsorStyle } from "@/lib/sponsors";
import { logger } from "@/server/logger";
import { createServerSupabase } from "@/server/supabase/server";
import type { Database } from "@/types/database.types";
import { EDITABLE_SETTINGS, type EditableSetting } from "./constants";
import { careersFormOf, type CareersFormValues } from "./careers-form";
import {
  footerFormOf,
  headerFormOf,
  heroFormOf,
  homepageFormOf,
  standardFooterOf,
  standardHeaderOf,
  standardHeroOf,
  type FooterFormValues,
  type HeaderFormValues,
  type HeroFormValues,
  type HomepageFormValues,
  type StandardFooter,
  type StandardHeader,
  type StandardHero,
} from "./form";
import { searchLinksFormOf, type SearchLinksFormValues } from "./search-links-form";
import { sponsorEditViewsOf, type SponsorEditView } from "./sponsor-view";

/**
 * What the Site content pages start from (S7-T10, FR-ADM-10): the settings as the public site would show them (the
 * saved values over the built-in defaults, BR-81), and which of the four have been saved at all. Read as the
 * signed-in admin and never cached: `getSiteSettings` of the public side keeps its answer for minutes, and an editor
 * must open on what was last saved. A failed read throws, so the error page shows it.
 */
export interface SiteContent {
  settings: SiteSettings;
  saved: Record<EditableSetting, boolean>;
}

/** The same read for any client (the integration tests pass the admin's). */
export async function readSiteContent(supabase: SupabaseClient<Database>): Promise<SiteContent> {
  const { data, error } = await supabase.from("site_settings").select("key, value");
  if (error) {
    logger.error("the site content could not be read for the editor", { errorCode: error.code });
    throw error;
  }
  const saved = Object.fromEntries(
    EDITABLE_SETTINGS.map((key) => [key, data.some((row) => row.key === key)]),
  ) as Record<EditableSetting, boolean>;
  return { settings: mergeSiteSettings(data, logger), saved };
}

export async function getSiteContent(): Promise<SiteContent> {
  return readSiteContent(await createServerSupabase());
}

export interface HeaderPage {
  initial: HeaderFormValues;
  standard: StandardHeader;
}

/**
 * What the Header page opens with: the saved header (or, where nothing is saved, the links and the button visitors see
 * today) and the standard header for the empty boxes and the picture. The standard one is worked out by the same
 * builder the public header uses, so the two cannot drift apart.
 */
export async function getHeaderPage(): Promise<HeaderPage> {
  const [{ settings }, translate] = await Promise.all([getSiteContent(), getTranslate()]);
  const standard = standardHeaderOf(buildHeader({}, getFeatureFlags(), translate));
  return { initial: headerFormOf(settings.header, standard), standard };
}

export interface FooterPage {
  initial: FooterFormValues;
  standard: StandardFooter;
}

/** What the Footer page opens with, worked out the same way with `buildFooter` (the brand name is the saved header's). */
export async function getFooterPage(): Promise<FooterPage> {
  const [{ settings }, translate, year] = await Promise.all([
    getSiteContent(),
    getTranslate(),
    getCurrentYear(),
  ]);
  const standard = standardFooterOf(
    buildFooter({ header: settings.header, footer: {} }, getFeatureFlags(), translate, year),
  );
  return { initial: footerFormOf(settings.footer, standard), standard };
}

export interface CareersContentPage {
  initial: CareersFormValues;
  /** False while nothing is saved: the boxes then hold the starting words, which are what visitors see today. */
  saved: boolean;
}

/**
 * What the Careers page content opens with (WEB-BL-022, ADR-273): the saved `careers_page` setting, or the starting words
 * where nothing is saved. A saved page is shown as the public page uses it, whole: an empty box stays empty and a hidden
 * section stays hidden.
 */
export async function getCareersContentPage(): Promise<CareersContentPage> {
  const { settings } = await getSiteContent();
  const { values, saved } = careersFormOf(settings.careers_page, CAREERS_PAGE_STARTING_WORDS);
  return { initial: values, saved };
}

export interface DisclaimersPage {
  initial: { footer: string; aiSearch: string };
}

/** What the Disclaimers page opens with: the saved texts, an empty box where none is saved (nothing shows then). */
export async function getDisclaimersPage(): Promise<DisclaimersPage> {
  const { settings } = await getSiteContent();
  return {
    initial: {
      footer: settings.disclaimers.footer ?? "",
      aiSearch: settings.disclaimers.aiSearch ?? "",
    },
  };
}

export interface ProjectFieldsPage {
  initial: {
    id: string;
    label: string;
    hint: string;
    required: boolean;
    appliesTo: (
      "apartment" | "villa" | "plot" | "vacant_land" | "flat" | "office" | "co_working"
    )[];
    on: boolean;
  }[];
}

/** What the Project form boxes page opens with: the saved boxes in order, none until the admin adds some (ADR-168). */
export async function getProjectFieldsPage(): Promise<ProjectFieldsPage> {
  const { settings } = await getSiteContent();
  return {
    initial: settings.project_fields.fields.map((field) => ({
      id: field.id,
      label: field.label,
      hint: field.hint ?? "",
      required: field.required,
      appliesTo: field.appliesTo,
      on: field.on,
    })),
  };
}

export interface HeroPage {
  initial: HeroFormValues;
  standard: StandardHero;
  /** The sponsors as saved, in their order, for the manager under the hero boxes (S7-T11). */
  sponsors: SponsorEditView[];
  /** The hero ad style as saved (ADR-182). */
  sponsorStyle: SponsorStyle;
  /** The live projects a sponsor can link to (ADR-189); empty when they cannot be read. */
  projects: { slug: string; name: string; developer: string }[];
}

/**
 * What the Hero page opens with: the saved hero, with the headline visitors see today in the headline box when none is
 * saved (the box cannot be left empty), and the standard headline and subtitle for the picture, worked out by the same
 * builder the home page uses.
 */
export async function getHeroPage(): Promise<HeroPage> {
  const [{ settings }, translate] = await Promise.all([getSiteContent(), getTranslate()]);
  // After the admin's own read (made with their session), so the page renders at request time: the project list
  // stamps the time it was read, which a prerender may not do.
  const live = await getProjects();
  const standard = standardHeroOf(
    buildHero({ ...settings, hero: { layout: settings.hero.layout } }, translate),
  );
  const { sponsors } = sponsorsPageOf(settings);
  // A failed read of the projects leaves the list empty: the admin can still link a sponsor to a website.
  const projects =
    live.status === "ok"
      ? live.projects.map((project) => ({
          slug: project.slug,
          name: project.name,
          developer: project.developerName,
        }))
      : [];
  return {
    initial: heroFormOf(settings.hero, standard),
    standard,
    sponsors,
    sponsorStyle: toSponsorStyle(settings.sponsors.style),
    projects,
  };
}

export interface HomepagePage {
  initial: HomepageFormValues;
}

/** What the Homepage page opens with: the saved switches and localities (the defaults where nothing is saved). */
export async function getHomepagePage(): Promise<HomepagePage> {
  const { settings } = await getSiteContent();
  return { initial: homepageFormOf(settings.homepage) };
}

export interface SponsorsPage {
  sponsors: SponsorEditView[];
  /** Stored entries the editor could not read (kept out of the list). */
  skipped: number;
}

/** What the sponsor manager opens with: the stored sponsors in their order, each with the addresses of its pictures. */
export async function getSponsorsPage(): Promise<SponsorsPage> {
  const { settings } = await getSiteContent();
  return sponsorsPageOf(settings);
}

/** The stored sponsors as the editor shows them; an entry it cannot read is left out, counted and logged. */
function sponsorsPageOf(settings: SiteSettings): SponsorsPage {
  const { sponsors, skipped } = sponsorEditViewsOf(
    settings.sponsors.ads,
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
  );
  if (skipped > 0) logger.warn("sponsors the editor could not read were left out", { skipped });
  return { sponsors, skipped };
}

export interface SearchLinksPage {
  initial: SearchLinksFormValues;
}

/** What the Search links page opens with: the saved block (every page ticked and no tabs where nothing is saved, ADR-268). */
export async function getSearchLinksPage(): Promise<SearchLinksPage> {
  const { settings } = await getSiteContent();
  return { initial: searchLinksFormOf(settings.footer_search_links) };
}

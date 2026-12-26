import { PROJECT_PRIME_DEFAULTS } from "@/lib/project-prime";
import { SEARCH_LINK_PAGES, type SiteSettings } from "./schemas";

/**
 * What the site shows when `site_settings` is empty or a row is unusable (BR-81). No visitor-facing
 * wording is set here: headings, taglines and the region's words are content, chosen by the content
 * team in the CMS (DEC-14) or taken from the message catalogue by the page that shows them.
 */
export const SITE_DEFAULTS: SiteSettings = {
  // No links or button key: nothing was saved, so the chrome builders show the standard ones. A saved `links: []` or `cta: null` means none (ADR-242).
  header: {},
  footer: {},
  // No search links until the super admin adds some (ADR-268); every page is ticked from the start.
  footer_search_links: { pages: [...SEARCH_LINK_PAGES], tabs: [] },
  hero: { layout: "search_desk" },
  homepage: {
    showFeatured: true,
    showProjectTypes: true,
    showDiscovery: true,
    showWhyUs: true,
    showCta: true,
    localities: [],
  },
  // An approximate box around Tamil Nadu, used only to check that a place lies in the launch area.
  region: { bounds: { south: 8.0, west: 76.2, north: 13.6, east: 80.4 } },
  // No sponsored banners until the admin adds some (Stage 8): the page shows no banner and no gap.
  sponsors: { ads: [] },
  // Every module is on until the admin switches it off (ADR-143); a module with no page built yet simply has nothing to show.
  content_modules: { blog: true, faq: true, careers: true },
  // No disclaimer until the super admin writes one (ADR-152): nothing shows and no gap is left.
  disclaimers: {},
  // No extra project form boxes until the super admin adds some (ADR-168).
  project_fields: { fields: [] },
  // No chosen developers: the home page picks them by itself.
  top_developers: { builderIds: [] },
  // No builder is picked for the Featured card or the Developer Spotlight until the admin picks one (ADR-191).
  sponsored_builders: { featured: [], spotlight: [] },
  // The Prime project amounts the owner chose (ADR-208) until the super admin saves others.
  project_prime: { ...PROJECT_PRIME_DEFAULTS },
  // Nothing saved: the Careers page shows its starting words (careers-page.ts) until the super admin saves the page (ADR-271).
  careers_page: {},
};

import { z } from "zod";
import { SPONSORED_BUILDERS_MAX } from "@/lib/sponsored-builders";
import { PROJECT_PRIME_AMOUNT_MAX } from "@/lib/project-prime";
import { PROMOTION_DAY } from "@/lib/promotion-dates";
import { TOP_DEVELOPERS_MAX } from "@/lib/top-developers";

/**
 * What the site content (CMS) may hold in `site_settings` (plan 06 section 6.6, BR-80 to BR-82).
 * These shapes carry no defaults: the defaults live in code (defaults.ts) and a stored value is
 * merged over them, so a missing field means "use the default", never "empty".
 *
 * `site_settings` is public to read, so nothing private may ever be stored in it.
 */

// A link is a path on this site or an https address; anything else (javascript:, data:, //host)
// is refused, because these values end up in anchors on every page.
const linkTarget = z
  .string()
  .max(2000)
  .refine((value) => /^\/(?!\/|\\)/.test(value) || /^https:\/\/[^\s]+$/.test(value), {
    message: "A link must be a path on this site or an https address.",
  });

/** The social networks the footer can show, in the order it shows them (ADR-267). */
export const FOOTER_SOCIAL_KEYS = [
  "facebook",
  "twitter",
  "linkedin",
  "youtube",
  "instagram",
  "whatsapp",
] as const;
export type FooterSocialKey = (typeof FOOTER_SOCIAL_KEYS)[number];

const httpsAddress = z
  .string()
  .max(2000)
  .refine((value) => /^https:\/\/[^\s]+$/.test(value), {
    message: "A social link must be an https address.",
  });

const navigationLink = z.object({ label: z.string().min(1).max(60), href: linkTarget });

/**
 * The header and footer keep "never saved" and "saved empty" apart (ADR-242, BR-81): a key that is absent means "use the
 * standard"; a saved empty list (or a `null` button) means "show none".
 */
const headerSchema = z.object({
  name: z.string().min(1).max(60).optional(),
  links: z.array(navigationLink).max(12).optional(),
  cta: navigationLink.nullable().optional(),
});

const footerSchema = z.object({
  about: z.string().max(400).optional(),
  contact: z
    .object({
      address: z.string().max(200).optional(),
      email: z.email().optional(),
      phone: z.string().max(30).optional(),
    })
    .optional(),
  links: z.array(navigationLink).max(20).optional(),
  /** The Company column (owner change, 26 Nov 2026): at most 6 links, one column. Absent in rows saved before it existed. */
  companyLinks: z.array(navigationLink).max(6).optional(),
  /**
   * The link groups (ADR-267): at most 6, each with a heading and at most 16 links. Absent means "never saved with
   * groups": the footer reads `links` and `companyLinks` as its first two groups. Present (even empty) means these
   * groups are all there is.
   */
  groups: z
    .array(z.object({ heading: z.string().min(1).max(60), links: z.array(navigationLink).max(16) }))
    .max(6)
    .optional(),
  /** One https address per network; a network left out is hidden. */
  social: z.partialRecord(z.enum(FOOTER_SOCIAL_KEYS), httpsAddress).optional(),
  /** Extra page links beside Privacy, Terms and Refund policy. */
  pageLinks: z.array(navigationLink).max(12).optional(),
  copyright: z.string().max(200).optional(),
});

/**
 * The pages the search link block can show on (ADR-268). All are ticked until the super admin saves a different choice;
 * a page that is not in the list never shows the block. The block is never on any other page.
 */
export const SEARCH_LINK_PAGES = [
  "home",
  "project",
  "property",
  "propertyList",
  "projectList",
  "blog",
  "builder",
  "agent",
] as const;
export type SearchLinkPage = (typeof SEARCH_LINK_PAGES)[number];

/**
 * The search link block above the footer (ADR-268): at most 4 tabs, each with at most 4 headings of at most 15 links.
 * It has its own key, so saving it never touches the footer. A tab, heading or link with nothing to show is left out
 * when the block is drawn.
 */
const searchLinksSchema = z.object({
  pages: z.array(z.enum(SEARCH_LINK_PAGES)).max(SEARCH_LINK_PAGES.length).optional(),
  tabs: z
    .array(
      z.object({
        name: z.string().min(1).max(60),
        groups: z
          .array(
            z.object({
              heading: z.string().min(1).max(60),
              links: z.array(navigationLink).max(15),
            }),
          )
          .max(4),
      }),
    )
    .max(4),
});

const heroSchema = z.object({
  eyebrow: z.string().max(80).optional(),
  title: z.string().min(1).max(120).optional(),
  subtitle: z.string().max(240).optional(),
  layout: z.enum(["search_desk", "split", "conversational"]),
});

const locality = z.object({
  label: z.string().min(1).max(60),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radiusKm: z.number().positive().max(100),
});

const homepageSchema = z.object({
  showFeatured: z.boolean(),
  showProjectTypes: z.boolean(),
  showDiscovery: z.boolean(),
  showWhyUs: z.boolean(),
  showCta: z.boolean(),
  localities: z.array(locality).max(30),
  /** The order of the sections below the hero. Read leniently: `resolveHomeOrder` drops unknown keys and adds missing ones. */
  order: z.array(z.string().max(40)).max(30).optional(),
});

const regionSchema = z.object({
  name: z.string().min(1).max(60).optional(),
  copyShort: z.string().min(1).max(120).optional(),
  bounds: z.object({
    south: z.number().min(-90).max(90),
    west: z.number().min(-180).max(180),
    north: z.number().min(-90).max(90),
    east: z.number().min(-180).max(180),
  }),
});

/**
 * The sponsored banners (FR-PUB-04, ADR-045). The list is checked one banner at a time when it is read
 * (`toSponsorAds`), so one unusable banner never takes the others down: here it only has to be a list.
 */
const sponsorsSchema = z.object({
  /** The hero ad style (ADR-182); read tolerantly by `toSponsorStyle`, so an unknown value falls back to the Showcase. */
  style: z.string().max(20).optional(),
  ads: z.array(z.unknown()).max(30),
});

/**
 * Which of the optional content modules (Blog, FAQ, Careers) are switched on (ADR-143, FR-ADM-16). A module that is off
 * answers 404 on its public pages and leaves the menus, the sitemap and the AI assistant, while its admin pages keep working.
 */
const contentModulesSchema = z.object({
  blog: z.boolean(),
  faq: z.boolean(),
  careers: z.boolean(),
});

/**
 * The two disclaimers the super admin writes (ADR-152): one in the footer of every public page, one on the AI search
 * page. Plain text; a missing or empty one means nothing is shown (there is no built-in wording).
 */
export const DISCLAIMER_MAX = 600;
const disclaimersSchema = z.object({
  footer: z.string().max(DISCLAIMER_MAX).optional(),
  aiSearch: z.string().max(DISCLAIMER_MAX).optional(),
});

/**
 * The extra text boxes the super admin adds to the builder's project form (ADR-168). At most ten, each with a label,
 * an optional hint, a required switch, the property types it applies to (none chosen means all) and an on switch. The
 * id is the key the answers are stored under on each project, so it never changes once made.
 */
export const PROJECT_FIELDS_MAX = 10;
export const PROJECT_FIELD_LABEL_MAX = 60;
export const PROJECT_FIELD_HINT_MAX = 200;
export const PROJECT_FIELD_VALUE_MAX = 500;
export const PROJECT_FIELD_ID = /^[a-z0-9][a-z0-9-]{5,39}$/;
/** The property types a box can be limited to (the same list as the project form's; a test keeps them equal). */
export const PROJECT_FIELD_PROPERTY_TYPES = [
  "apartment",
  "villa",
  "plot",
  "vacant_land",
  "flat",
  "office",
  "co_working",
] as const;
const projectFieldSchema = z.object({
  id: z.string().regex(PROJECT_FIELD_ID),
  label: z.string().min(1).max(PROJECT_FIELD_LABEL_MAX),
  hint: z.string().max(PROJECT_FIELD_HINT_MAX).optional(),
  required: z.boolean(),
  appliesTo: z.array(z.enum(PROJECT_FIELD_PROPERTY_TYPES)).max(PROJECT_FIELD_PROPERTY_TYPES.length),
  on: z.boolean(),
});
const projectFieldsSchema = z.object({
  fields: z.array(projectFieldSchema).max(PROJECT_FIELDS_MAX),
});

/**
 * A promotion's optional first and last day (ADR-210), India dates as `YYYY-MM-DD`, kept by id beside the list it
 * belongs to, so a list saved before the dates is read as it was. The public read leaves out an id that is not running
 * today (`running-promotions.ts`); the admin pages read the whole list with its dates.
 */
export const promotionDatesSchema = z.object({
  startsOn: z.string().regex(PROMOTION_DAY).optional(),
  endsOn: z.string().regex(PROMOTION_DAY).optional(),
});
const datesById = z.record(z.uuid(), promotionDatesSchema);

/**
 * The developers the home page's "Top developers" section shows, in order (at most 10). Empty means the section picks
 * developers by itself, as before. An id that is no longer a developer with a public project is skipped when it is read.
 */
const topDevelopersSchema = z.object({
  builderIds: z.array(z.uuid()).max(TOP_DEVELOPERS_MAX),
  dates: datesById.optional(),
});

/**
 * The builders and agents the super admin picked for the Featured project card (C) and the Developer Spotlight (D)
 * (ADR-191), at most 10 each. Empty means the slot shows nothing. An id that is no longer an active builder with a
 * public project is skipped when it is read.
 */
const sponsoredBuildersSchema = z.object({
  featured: z.array(z.uuid()).max(SPONSORED_BUILDERS_MAX),
  spotlight: z.array(z.uuid()).max(SPONSORED_BUILDERS_MAX),
  featuredDates: datesById.optional(),
  spotlightDates: datesById.optional(),
});

/**
 * The Prime project amounts (ADR-208): one per kind of project price, in whole rupees; null means no project priced that
 * way is Prime. The rule itself is in `lib/project-prime.ts`.
 */
const primeAmount = z.int().min(1).max(PROJECT_PRIME_AMOUNT_MAX).nullable();
const projectPrimeSchema = z.object({
  ratePerSqft: primeAmount,
  totalPrice: primeAmount,
  rentPerMonth: primeAmount,
  rentPerSqftMonth: primeAmount,
});

/**
 * The words and picture of the public Careers page (WEB-BL-022, ADR-271). Every sentence on the page is here, so the super
 * admin can change it without a release; the code holds only the starting words (`careers-page.ts`), used until the first
 * save. Two shapes share these limits: `careersPageSchema` is what the admin's save writes (every box present, an empty
 * box allowed, the headline never empty); the setting is read with every field optional (`storedCareersPageSchema`), so a
 * row that lacks a field never sinks the whole page, and `resolveCareersPage` turns it into what the page draws. After a
 * save the stored version is used whole: an empty box or a hidden section is not drawn and does not fall back to the
 * starting words.
 */
export const CAREERS_PAGE_LIMITS = {
  eyebrow: 80,
  headline: 120,
  emphasis: 120,
  text: 400,
  buttonLabel: 40,
  imageUrl: 2000,
  imageAlt: 160,
  sectionHeading: 80,
  itemTitle: 80,
  itemText: 300,
  points: 6,
  steps: 5,
  openJobsHeading: 80,
  metaTitle: 70,
  metaDescription: 200,
} as const;

/**
 * Whether an address may be drawn as the banner picture: one the site's own picture storage serves (next/image is set up
 * for those hosts only, and any other host would break the page). The admin's save refuses anything else.
 */
export function isCareersPictureAddress(value: string): boolean {
  try {
    const address = new URL(value);
    if (!address.pathname.startsWith("/storage/v1/object/public/")) return false;
    if (address.protocol === "https:") return address.hostname.endsWith(".supabase.co");
    return (
      address.protocol === "http:" && address.hostname === "127.0.0.1" && address.port === "54321"
    );
  } catch {
    return false;
  }
}

const careersItemSchema = z.object({
  title: z.string().max(CAREERS_PAGE_LIMITS.itemTitle),
  text: z.string().max(CAREERS_PAGE_LIMITS.itemText),
});

export const careersPageSchema = z.object({
  /** The small line above the headline. */
  eyebrow: z.string().max(CAREERS_PAGE_LIMITS.eyebrow),
  headline: z.string().trim().min(1).max(CAREERS_PAGE_LIMITS.headline),
  /** The words of the headline to set in colour; they must appear in the headline, otherwise the headline is plain. */
  emphasis: z.string().max(CAREERS_PAGE_LIMITS.emphasis),
  text: z.string().max(CAREERS_PAGE_LIMITS.text),
  buttonLabel: z.string().max(CAREERS_PAGE_LIMITS.buttonLabel),
  /** A picture in the site's picture storage, or empty for the arch panel. */
  imageUrl: z
    .string()
    .max(CAREERS_PAGE_LIMITS.imageUrl)
    .refine((value) => value === "" || isCareersPictureAddress(value), {
      message: "The picture must be one stored on this site.",
    }),
  /** What the picture shows, for screen readers; empty marks the picture as decoration. */
  imageAlt: z.string().max(CAREERS_PAGE_LIMITS.imageAlt),
  howWeWork: z.object({
    show: z.boolean(),
    heading: z.string().max(CAREERS_PAGE_LIMITS.sectionHeading),
    points: z.array(careersItemSchema).max(CAREERS_PAGE_LIMITS.points),
  }),
  openJobsHeading: z.string().max(CAREERS_PAGE_LIMITS.openJobsHeading),
  howToApply: z.object({
    show: z.boolean(),
    heading: z.string().max(CAREERS_PAGE_LIMITS.sectionHeading),
    steps: z.array(careersItemSchema).max(CAREERS_PAGE_LIMITS.steps),
  }),
  /** The title and description a search engine shows. */
  metaTitle: z.string().max(CAREERS_PAGE_LIMITS.metaTitle),
  metaDescription: z.string().max(CAREERS_PAGE_LIMITS.metaDescription),
});

/** What the admin saves: every box present. */
export type CareersPageSettings = z.infer<typeof careersPageSchema>;

/** What is read from `site_settings`: nothing is required, so a missing key means "never saved". */
const storedCareersPageSchema = careersPageSchema.partial();

export const SITE_SETTING_SCHEMAS = {
  header: headerSchema,
  footer: footerSchema,
  footer_search_links: searchLinksSchema,
  hero: heroSchema,
  homepage: homepageSchema,
  region: regionSchema,
  sponsors: sponsorsSchema,
  content_modules: contentModulesSchema,
  disclaimers: disclaimersSchema,
  project_fields: projectFieldsSchema,
  top_developers: topDevelopersSchema,
  sponsored_builders: sponsoredBuildersSchema,
  project_prime: projectPrimeSchema,
  careers_page: storedCareersPageSchema,
} as const;

export type SiteSettingKey = keyof typeof SITE_SETTING_SCHEMAS;

export type SiteSettings = { [Key in SiteSettingKey]: z.infer<(typeof SITE_SETTING_SCHEMAS)[Key]> };

export const SITE_SETTING_KEYS = Object.keys(SITE_SETTING_SCHEMAS) as SiteSettingKey[];

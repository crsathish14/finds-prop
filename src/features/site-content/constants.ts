/**
 * The settings the admin edits on the four Site content pages (S7-T10, FR-ADM-10, FR-ADM-11). Each page saves its own
 * row of `site_settings`, so saving the hero never touches the header, the footer or the sponsors (S7-T11). The
 * `region` row has no editor in the approved design and stays as it was seeded.
 */
import type { FooterSocialKey, SearchLinkPage } from "@/features/site";

export const EDITABLE_SETTINGS = [
  "header",
  "hero",
  "homepage",
  "footer",
  "footer_search_links",
  "content_modules",
  "disclaimers",
  "project_fields",
  "top_developers",
  "sponsored_builders",
  "project_prime",
  "careers_page",
] as const;
export type EditableSetting = (typeof EDITABLE_SETTINGS)[number];

/** How many links the header and the footer may hold (the same limits the public side reads with). */
export const HEADER_LINKS_MAX = 12;
/** The footer holds 6 link groups of 16 links at most, and 12 page links beside Privacy, Terms and Refund policy (ADR-267). */
export const FOOTER_GROUPS_MAX = 6;
export const FOOTER_GROUP_LINKS_MAX = 16;
export const FOOTER_PAGE_LINKS_MAX = 12;
/** The social networks of the footer, in the order it shows them. */
export const FOOTER_SOCIAL_NETWORKS = [
  "facebook",
  "twitter",
  "linkedin",
  "youtube",
  "instagram",
  "whatsapp",
] as const satisfies readonly FooterSocialKey[];
/**
 * The search link block holds 4 tabs, each with 4 headings of 15 links at most (ADR-268). A tab name and a heading are as
 * long as a link label.
 */
export const SEARCH_LINKS_TABS_MAX = 4;
export const SEARCH_LINKS_GROUPS_MAX = 4;
export const SEARCH_LINKS_LINKS_MAX = 15;
export const SEARCH_LINKS_NAME_MAX = 60;
/** The pages the block can show on, in the order the admin sees them (the public side holds the same list; a test keeps them equal). */
export const SEARCH_LINK_PAGE_KEYS = [
  "home",
  "project",
  "property",
  "propertyList",
  "projectList",
  "blog",
  "builder",
  "agent",
] as const satisfies readonly SearchLinkPage[];
/** A group's heading is as long as a link label. */
export const FOOTER_GROUP_HEADING_MAX = 60;

/**
 * How many curated localities the admin may keep (ADD-11, owner decision 9 Nov 2026). The public side still reads up
 * to 30, so a longer list that is already stored stays readable; only a save is held to this limit.
 */
export const LOCALITIES_MAX = 8;

/** The search distance offered for a locality, in kilometres, and the one a new row starts with (ADD-11). */
export const LOCALITY_RADII_KM = [2, 3, 4, 5, 6] as const;
export const DEFAULT_LOCALITY_RADIUS_KM = 3;

/** The hero arrangements (FR-ADM-11, ADR-177): the same words and search, with the banner under or beside the search; Conversational is a centred joined search bar with sample requests and a banner strip. */
export const HERO_LAYOUTS = ["search_desk", "split", "conversational"] as const;
export type HeroLayout = (typeof HERO_LAYOUTS)[number];

/** Text limits, the same as the shapes the public side reads (`features/site/schemas.ts`). */
export const SITE_NAME_MAX = 60;
export const LINK_LABEL_MAX = 60;
export const LINK_TARGET_MAX = 2000;
export const HERO_EYEBROW_MAX = 80;
export const HERO_TITLE_MAX = 120;
export const HERO_SUBTITLE_MAX = 240;
export const FOOTER_ABOUT_MAX = 400;
export const FOOTER_ADDRESS_MAX = 200;
export const FOOTER_PHONE_MAX = 30;
export const FOOTER_COPYRIGHT_MAX = 200;
/** How long each disclaimer may be (ADR-152): the same limit the public side reads with. */
export const DISCLAIMER_MAX = 600;
/** The extra project form boxes (ADR-168): the same limits the public side reads with. */
export const PROJECT_FIELDS_MAX = 10;
export const PROJECT_FIELD_LABEL_MAX = 60;
export const PROJECT_FIELD_HINT_MAX = 200;
/** What a box id looks like, and the property types a box can be limited to (the site's shape repeats both; a test holds them equal). */
export const PROJECT_FIELD_ID = /^[a-z0-9][a-z0-9-]{5,39}$/;
export const PROJECT_FIELD_PROPERTY_TYPES = [
  "apartment",
  "villa",
  "plot",
  "vacant_land",
  "flat",
  "office",
  "co_working",
] as const;
export const LOCALITY_LABEL_MAX = 60;
export const LOCALITY_RADIUS_MAX_KM = 100;

/**
 * How many sponsors the admin may keep (owner decision 9 Nov 2026); the public side still reads up to 30, so a longer
 * list that is already stored stays readable and only a save is held to this limit.
 */
export const SPONSORS_MAX = 10;

/** The most a sponsor's picture may weigh: 150 KB (the approved screen, DEC-15). The bucket's own hard cap is 500 KB. */
export const SPONSOR_IMAGE_MAX_KB = 150;
export const SPONSOR_IMAGE_MAX_BYTES = SPONSOR_IMAGE_MAX_KB * 1024;

/** The Showcase and Cinematic photo (ADR-182): heavier than a banner, as it fills a large area (the bucket's cap is 500 KB). */
export const SPONSOR_PHOTO_MAX_KB = 480;
export const SPONSOR_PHOTO_MAX_BYTES = SPONSOR_PHOTO_MAX_KB * 1024;

/**
 * The public bucket the sponsors' pictures are kept in, under `sponsors/<the sponsor's id>/`. The same name as the
 * public side's `SPONSOR_BUCKET` (a test holds them together); it is repeated here because the browser code of this
 * feature may not take values from another feature's index.
 */
export const SPONSOR_IMAGE_BUCKET = "site-assets";

export const SPONSOR_ADVERTISER_MAX = 80;
export const SPONSOR_ALT_MAX = 200;
export const SPONSOR_HREF_MAX = 2000;

/**
 * The banner picture of the public Careers page (WEB-BL-022, ADR-273): a file of the same public bucket as the sponsors'
 * pictures, kept in its own folder `careers/` (the hourly clean-up of the Blog only looks under `blog/`, so nothing here
 * is ever swept). The bucket takes JPG, PNG and WEBP up to 512 KB; the page asks for 480 KB, so a picture that passes
 * the check always fits the bucket.
 */
export const CAREERS_PICTURE_BUCKET = "site-assets";
export const CAREERS_PICTURE_FOLDER = "careers/";
export const CAREERS_PICTURE_MAX_KB = 480;
export const CAREERS_PICTURE_MAX_BYTES = CAREERS_PICTURE_MAX_KB * 1024;
export const CAREERS_PICTURE_TYPES = ["image/webp", "image/jpeg", "image/png"] as const;

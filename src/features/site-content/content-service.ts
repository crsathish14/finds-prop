import { ActionError } from "@/server/actions/normalise-error";
import { careersPageSchema, SITE_SETTING_SCHEMAS } from "@/features/site";
import { compactDates, type PromotionDates } from "@/lib/promotion-dates";
import { FOOTER_SOCIAL_NETWORKS, SEARCH_LINK_PAGE_KEYS, type EditableSetting } from "./constants";
import type {
  CareersPageInput,
  ContentModulesInput,
  DisclaimersInput,
  TopDevelopersInput,
  FooterInput,
  HeaderInput,
  HeroInput,
  HomepageInput,
  ProjectFieldsInput,
  ProjectPrimeInput,
  SearchLinksInput,
  SponsoredBuildersInput,
} from "./schemas";

/**
 * The rules of saving the site content (S7-T10, FR-ADM-10, FR-ADM-11), apart from the code that reaches the database
 * so they can be tested with a stand-in. The real store is in `service.ts`: it acts as the signed-in admin, so the
 * database's own policies decide what is allowed (only the super admin may write `site_settings`; the audit trigger
 * records which setting changed, never its content). The action has already checked the caller is the super admin
 * and counted the rate limit.
 */

/** The launch area, as the `region` setting holds it. */
export interface RegionBounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

/** Calls made as the signed-in admin. */
export interface ContentStore {
  /** Replaces one setting's value (adds the row the first time). Throws the database's failure through `mapContentError`. */
  write(key: EditableSetting, value: Record<string, unknown>): Promise<void>;
  /** The launch area a locality must lie in: the saved `region` setting, or the built-in box. */
  readBounds(): Promise<RegionBounds>;
}

/** What was saved: enough for the page to say which setting changed. */
export interface ContentDone {
  key: EditableSetting;
}

/** What the database says when a call fails. */
export interface ContentFailure {
  code?: string | undefined;
  message?: string | undefined;
}

/** Turns what the database raises into the closed set of action errors. */
export function mapContentError(failure: ContentFailure): ActionError {
  const { code } = failure;
  if (code === "42501") {
    return new ActionError("FORBIDDEN", "You don't have permission to do that.");
  }
  if (code === "23514" || code === "22P02" || code === "23502") {
    return new ActionError("VALIDATION", "The site content is not valid");
  }
  return new ActionError("INTERNAL", "The site content could not be saved");
}

/** An object without the keys that hold nothing: a cleared optional box is left out, so the default shows again (BR-81). The header's button and the lists are kept even when empty (ADR-242). */
function compact<T extends Record<string, unknown>>(source: T): Record<string, unknown> {
  const kept: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(source)) {
    if (value !== undefined && value !== null) kept[name] = value;
  }
  return kept;
}

export function headerValue(input: HeaderInput): Record<string, unknown> {
  // A saved empty list and a `null` button mean "show none"; they are written on purpose, not left out (ADR-242).
  return {
    ...compact({ name: input.name }),
    links: input.links.map((link) => ({ label: link.label, href: link.href })),
    cta: input.cta ? { label: input.cta.label, href: input.cta.href } : null,
  };
}

/** The networks that have an address, in the footer's fixed order. */
function socialOf(
  social: Partial<Record<string, string | null>> | undefined,
): Record<string, string> | null {
  const kept = FOOTER_SOCIAL_NETWORKS.flatMap((key) => {
    const address = social?.[key];
    return address ? [[key, address] as const] : [];
  });
  return kept.length > 0 ? Object.fromEntries(kept) : null;
}

export function footerValue(input: FooterInput): Record<string, unknown> {
  const contact = input.contact
    ? compact({
        address: input.contact.address,
        email: input.contact.email,
        phone: input.contact.phone,
      })
    : {};
  return compact({
    about: input.about,
    contact: Object.keys(contact).length > 0 ? contact : null,
    // Saved groups are all the footer shows: the old `links` and `companyLinks` are no longer written (ADR-267).
    groups: input.groups.map((group) => ({
      heading: group.heading,
      links: group.links.map((link) => ({ label: link.label, href: link.href })),
    })),
    social: socialOf(input.social),
    pageLinks: input.pageLinks.map((link) => ({ label: link.label, href: link.href })),
    copyright: input.copyright,
  });
}

/** The search link block: the chosen pages in the admin's fixed order (each once), and the tabs as typed (ADR-268). */
export function searchLinksValue(input: SearchLinksInput): Record<string, unknown> {
  return {
    pages: SEARCH_LINK_PAGE_KEYS.filter((page) => input.pages.includes(page)),
    tabs: input.tabs.map((tab) => ({
      name: tab.name,
      groups: tab.groups.map((group) => ({
        heading: group.heading,
        links: group.links.map((link) => ({ label: link.label, href: link.href })),
      })),
    })),
  };
}

/** The two disclaimers: a blank one is left out, so nothing shows for it (ADR-152). */
export function disclaimersValue(input: DisclaimersInput): Record<string, unknown> {
  return compact({ footer: input.footer, aiSearch: input.aiSearch });
}

/** The extra project form boxes in the order given; a blank hint is left out and the types are kept once each (ADR-168). */
export function projectFieldsValue(input: ProjectFieldsInput): Record<string, unknown> {
  return {
    fields: input.fields.map((field) =>
      compact({
        id: field.id,
        label: field.label,
        hint: field.hint,
        required: field.required,
        appliesTo: [...new Set(field.appliesTo)],
        on: field.on,
      }),
    ),
  };
}

export function heroValue(input: HeroInput): Record<string, unknown> {
  return compact({
    eyebrow: input.eyebrow,
    title: input.title,
    subtitle: input.subtitle,
    layout: input.layout,
  });
}

export function homepageValue(input: HomepageInput): Record<string, unknown> {
  return {
    showFeatured: input.showFeatured,
    showProjectTypes: input.showProjectTypes,
    showDiscovery: input.showDiscovery,
    showWhyUs: input.showWhyUs,
    showCta: input.showCta,
    ...(input.order ? { order: input.order } : {}),
    localities: input.localities.map((place) => ({
      label: place.label,
      lat: place.lat,
      lng: place.lng,
      radiusKm: place.radiusKm,
    })),
  };
}

export function contentModulesValue(input: ContentModulesInput): Record<string, unknown> {
  return { blog: input.blog, faq: input.faq, careers: input.careers };
}

/** True when the point lies outside the launch area. */
export function isOutside(lat: number, lng: number, bounds: RegionBounds): boolean {
  return lat < bounds.south || lat > bounds.north || lng < bounds.west || lng > bounds.east;
}

/**
 * Writes one setting after checking it once more against the shape the public side reads: a value that shape would
 * ignore must never be stored, because the whole setting would then silently fall back to the defaults.
 */
async function publish(
  store: ContentStore,
  key: EditableSetting,
  value: Record<string, unknown>,
): Promise<ContentDone> {
  const readable = SITE_SETTING_SCHEMAS[key].safeParse(value);
  if (!readable.success) {
    throw new ActionError("INTERNAL", `The ${key} setting does not match the shape the site reads`);
  }
  await store.write(key, value);
  return { key };
}

export function saveHeaderContent(store: ContentStore, input: HeaderInput): Promise<ContentDone> {
  return publish(store, "header", headerValue(input));
}

export function saveFooterContent(store: ContentStore, input: FooterInput): Promise<ContentDone> {
  return publish(store, "footer", footerValue(input));
}

/** Saves the search link block above the footer (ADR-268). */
export function saveSearchLinksContent(
  store: ContentStore,
  input: SearchLinksInput,
): Promise<ContentDone> {
  return publish(store, "footer_search_links", searchLinksValue(input));
}

/** Items with both boxes empty are dropped: the page would not draw them (ADR-271). */
function careersItemsOf(items: readonly { title: string; text: string }[]) {
  return items
    .filter((item) => item.title !== "" || item.text !== "")
    .map((item) => ({ title: item.title, text: item.text }));
}

/**
 * The whole `careers_page` setting from what the form sent (ADR-273): every box present, an empty one as an empty
 * string, a point or step with nothing in it left out.
 */
export function careersPageValue(input: CareersPageInput): Record<string, unknown> {
  return {
    eyebrow: input.eyebrow,
    headline: input.headline,
    emphasis: input.emphasis,
    text: input.text,
    buttonLabel: input.buttonLabel,
    imageUrl: input.imageUrl,
    imageAlt: input.imageAlt,
    howWeWork: {
      show: input.howWeWork.show,
      heading: input.howWeWork.heading,
      points: careersItemsOf(input.howWeWork.points),
    },
    openJobsHeading: input.openJobsHeading,
    howToApply: {
      show: input.howToApply.show,
      heading: input.howToApply.heading,
      steps: careersItemsOf(input.howToApply.steps),
    },
    metaTitle: input.metaTitle,
    metaDescription: input.metaDescription,
  };
}

/**
 * Saves the content of the public Careers page (WEB-BL-022, ADR-273): the whole setting replaces the stored one. It is
 * checked against `careersPageSchema`, the shape that admin save and public page share, before it is written.
 */
export function saveCareersPageContent(
  store: ContentStore,
  input: CareersPageInput,
): Promise<ContentDone> {
  const value = careersPageValue(input);
  if (!careersPageSchema.safeParse(value).success) {
    throw new ActionError(
      "INTERNAL",
      "The careers_page setting does not match the shape the page reads",
    );
  }
  return publish(store, "careers_page", value);
}

/** Switches the Blog, FAQ and Careers modules on or off (ADR-143). */
export function saveContentModulesContent(
  store: ContentStore,
  input: ContentModulesInput,
): Promise<ContentDone> {
  return publish(store, "content_modules", contentModulesValue(input));
}

/** Saves the footer and AI search disclaimers (ADR-152). */
export function saveDisclaimersContent(
  store: ContentStore,
  input: DisclaimersInput,
): Promise<ContentDone> {
  return publish(store, "disclaimers", disclaimersValue(input));
}

/** Saves the extra project form boxes (ADR-168). */
export function saveProjectFieldsContent(
  store: ContentStore,
  input: ProjectFieldsInput,
): Promise<ContentDone> {
  return publish(store, "project_fields", projectFieldsValue(input));
}

/**
 * Saves the Prime project amounts (ADR-208). Every amount is written, an empty one as null, so a cleared amount stays
 * cleared instead of falling back to the built-in one.
 */
export function saveProjectPrimeContent(
  store: ContentStore,
  input: ProjectPrimeInput,
): Promise<ContentDone> {
  return publish(store, "project_prime", {
    ratePerSqft: input.ratePerSqft,
    totalPrice: input.totalPrice,
    rentPerMonth: input.rentPerMonth,
    rentPerSqftMonth: input.rentPerSqftMonth,
  });
}

/**
 * The dates kept for a list (ADR-210): only for ids still in the list, and only the days given, so a removed pick
 * leaves no dates behind and an undated pick stores nothing.
 */
export function datesFor(
  ids: readonly string[],
  dates: Readonly<Record<string, PromotionDates>> | undefined,
): Record<string, PromotionDates> {
  const kept: Record<string, PromotionDates> = {};
  for (const id of ids) {
    const given = dates?.[id];
    if (given === undefined) continue;
    const compact = compactDates(given);
    if (Object.keys(compact).length > 0) kept[id] = compact;
  }
  return kept;
}

/** Saves the chosen developers of the home page, in order, with their dates (ADR-210). */
export function saveTopDevelopersContent(
  store: ContentStore,
  input: TopDevelopersInput,
): Promise<ContentDone> {
  return publish(store, "top_developers", {
    builderIds: input.builderIds,
    dates: datesFor(input.builderIds, input.dates),
  });
}

/** Saves the builders and agents picked for the Featured card and the Developer Spotlight (ADR-191). */
export function saveSponsoredBuildersContent(
  store: ContentStore,
  input: SponsoredBuildersInput,
): Promise<ContentDone> {
  return publish(store, "sponsored_builders", {
    featured: input.featured,
    spotlight: input.spotlight,
    featuredDates: datesFor(input.featured, input.featuredDates),
    spotlightDates: datesFor(input.spotlight, input.spotlightDates),
  });
}

export function saveHeroContent(store: ContentStore, input: HeroInput): Promise<ContentDone> {
  return publish(store, "hero", heroValue(input));
}

/**
 * The homepage switches and the curated localities. A locality must lie inside the launch area (the `region`
 * setting): a mistyped coordinate would otherwise send visitors to a place with no homes. The refusal names the
 * latitude box of each row that is outside, so the screen can put the sentence on that row.
 */
export async function saveHomepageContent(
  store: ContentStore,
  input: HomepageInput,
): Promise<ContentDone> {
  const bounds = await store.readBounds();
  const fieldErrors: Record<string, { key: string }[]> = {};
  input.localities.forEach((place, index) => {
    if (isOutside(place.lat, place.lng, bounds)) {
      fieldErrors[`localities.${index}.lat`] = [{ key: "validation.outsideRegion" }];
    }
  });
  if (Object.keys(fieldErrors).length > 0) {
    throw new ActionError("VALIDATION", "A locality lies outside the area the site covers", {
      fieldErrors,
    });
  }
  return publish(store, "homepage", homepageValue(input));
}

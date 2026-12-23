import type { FooterSocialKey, SiteSettings } from "@/features/site";
import { FOOTER_SOCIAL_NETWORKS } from "./constants";
import { resolveHomeOrder, type HomeSectionKey } from "@/lib/home-sections";

/**
 * What the Header and Footer pages do with the values, kept apart from the screens so they can be tested on their own
 * (S7-T10, FR-ADM-10): where the boxes start (what is saved, or what visitors see today when nothing is), the payload a
 * save sends, the server's problems put on the boxes they belong to, and the small picture beside the boxes. Pure: no
 * server code, so a client island may import it.
 *
 * The standard header and footer (links, button, copyright line) are worked out on the server with the same builders the
 * public pages use (`buildHeader`, `buildFooter`) and passed in, so the picture and the real page apply one rule: an
 * empty name, about or copyright box means "use the standard" (BR-81), an empty list means "show none" (ADR-242).
 */

/** A link as stored. */
export interface FormLink {
  label: string;
  href: string;
}

/** A link row in the list: the id is the page's own, never shown or saved. */
export interface LinkRowValue extends FormLink {
  id: string;
}

export interface LinkRowProblems {
  label?: string;
  href?: string;
}

/** Problems by the field path the server uses ("links.2.href"), already in words. */
export type Problems = Readonly<Record<string, string>>;

/** The rows of a list of links, numbered so the page and the browser agree on them (no random ids before the first click). */
export function linkRowsOf(links: readonly FormLink[], prefix: string): LinkRowValue[] {
  return links.map((link, index) => ({
    id: `${prefix}-${index + 1}`,
    label: link.label,
    href: link.href,
  }));
}

const linksOf = (rows: readonly FormLink[]): FormLink[] =>
  rows.map((row) => ({ label: row.label, href: row.href }));

/** The problems of the link rows, put on the row that has them (a path names the row by its place in the list). */
export function linkProblemsOf(
  prefix: string,
  problems: Problems,
  rows: readonly { id: string }[],
): Record<string, LinkRowProblems> {
  const found: Record<string, LinkRowProblems> = {};
  const pattern = new RegExp(`^${prefix}\\.(\\d+)\\.(label|href)$`);
  for (const [path, message] of Object.entries(problems)) {
    const match = pattern.exec(path);
    const place = match?.[1];
    const box = match?.[2];
    const row = place === undefined ? undefined : rows[Number(place)];
    if (!row || (box !== "label" && box !== "href")) continue;
    found[row.id] = { ...found[row.id], [box]: message };
  }
  return found;
}

const filled = (typed: string) => typed.trim() !== "";

// --- header ------------------------------------------------------------------------------------------------------

/** What the public header shows when nothing is saved, as `buildHeader` works it out (links already filtered by flags). */
export interface StandardHeader {
  brandName: string;
  links: FormLink[];
  cta?: FormLink | undefined;
}

/** The standard header from what `buildHeader` returned for a header with nothing saved. */
export function standardHeaderOf(model: {
  brandName: string;
  links: readonly FormLink[];
  cta?: FormLink | undefined;
}): StandardHeader {
  return {
    brandName: model.brandName,
    links: linksOf(model.links),
    ...(model.cta ? { cta: { label: model.cta.label, href: model.cta.href } } : {}),
  };
}

export interface HeaderFormValues {
  name: string;
  links: FormLink[];
  ctaLabel: string;
  ctaHref: string;
}

/**
 * Where the Header page's boxes start. Saved links and button are shown as saved; when none are saved, the boxes start
 * with the links and the button visitors see today, so the admin edits from what is there instead of from a blank list.
 * The site name starts empty when none is saved ("Leave the name empty to use Find Prop").
 */
export function headerFormOf(
  saved: SiteSettings["header"],
  standard: StandardHeader,
): HeaderFormValues {
  // Absent means never saved: start from what visitors see. A saved empty list or a saved "no button" starts empty (ADR-242).
  const cta = saved.cta === undefined ? standard.cta : saved.cta;
  return {
    name: saved.name ?? "",
    links: linksOf(saved.links ?? standard.links),
    ctaLabel: cta?.label ?? "",
    ctaHref: cta?.href ?? "",
  };
}

export function headerPayloadOf(values: {
  name: string;
  links: readonly FormLink[];
  ctaLabel: string;
  ctaHref: string;
}): Record<string, unknown> {
  return {
    name: values.name,
    links: linksOf(values.links),
    cta: { label: values.ctaLabel, href: values.ctaHref },
  };
}

export interface HeaderProblems {
  name?: string;
  ctaLabel?: string;
  ctaHref?: string;
  links?: Record<string, LinkRowProblems>;
}

export function headerProblemsOf(
  problems: Problems,
  rows: readonly { id: string }[],
): HeaderProblems {
  const links = linkProblemsOf("links", problems, rows);
  return {
    ...(problems.name ? { name: problems.name } : {}),
    ...(problems["cta.label"] ? { ctaLabel: problems["cta.label"] } : {}),
    ...(problems["cta.href"] ? { ctaHref: problems["cta.href"] } : {}),
    ...(Object.keys(links).length > 0 ? { links } : {}),
  };
}

export interface HeaderPicture {
  brandName: string;
  links: string[];
  cta?: string;
}

/** The small picture of the header: what the public header would show if the boxes were saved as they are. */
export function headerPictureOf(
  values: { name: string; links: readonly FormLink[]; ctaLabel: string; ctaHref: string },
  standard: StandardHeader,
): HeaderPicture {
  const typedLinks = values.links
    .filter((link) => filled(link.label))
    .map((link) => link.label.trim());
  // Boxes saved as they are: every box emptied means no links and no button (ADR-242).
  const cta = values.ctaLabel.trim();
  return {
    brandName: values.name.trim() || standard.brandName,
    links: typedLinks,
    ...(cta ? { cta } : {}),
  };
}

// --- footer ------------------------------------------------------------------------------------------------------

/** What the public footer shows when nothing is saved, as `buildFooter` works it out. */
export interface StandardFooter {
  brandName: string;
  links: FormLink[];
  companyLinks: FormLink[];
  copyright: string;
  /** The words the public footer shows around the links (group headings, Privacy/Terms/Refund policy, GST line); the picture draws them. */
  words?: {
    headings: { links: string; companyLinks: string };
    legalLabels: string[];
    gstin: string;
  };
}

/** The standard footer from what `buildFooter` returned for a footer with no links and no copyright line saved. */
export function standardFooterOf(model: {
  brandName: string;
  links: readonly FormLink[];
  companyLinks: readonly FormLink[];
  copyright: string;
  columnHeading?: string;
  companyHeading?: string;
  legalLinks?: readonly { label: string }[];
  gstin?: string;
}): StandardFooter {
  return {
    brandName: model.brandName,
    links: linksOf(model.links),
    companyLinks: linksOf(model.companyLinks),
    copyright: model.copyright,
    ...(model.columnHeading !== undefined &&
    model.companyHeading !== undefined &&
    model.legalLinks !== undefined &&
    model.gstin !== undefined
      ? {
          words: {
            headings: { links: model.columnHeading, companyLinks: model.companyHeading },
            legalLabels: model.legalLinks.map((link) => link.label),
            gstin: model.gstin,
          },
        }
      : {}),
  };
}

/** A footer link group as the form holds it. */
export interface FormGroup {
  heading: string;
  links: FormLink[];
}

/** One address box per network; an empty box hides the network. */
export type SocialValues = Record<FooterSocialKey, string>;

export interface FooterFormValues {
  about: string;
  phone: string;
  email: string;
  address: string;
  groups: FormGroup[];
  social: SocialValues;
  pageLinks: FormLink[];
  copyright: string;
}

const groupsOf = (groups: readonly FormGroup[]): FormGroup[] =>
  groups.map((group) => ({ heading: group.heading, links: linksOf(group.links) }));

/**
 * Where the Footer page's boxes start. Saved groups open as they are (an empty list starts empty, ADR-242). Before the
 * first save with groups, the two standard lists (Explore and Company) open as the first two groups, filled with what
 * was saved for them or, where nothing was, the links visitors see today (ADR-263).
 */
export function footerFormOf(
  saved: SiteSettings["footer"],
  standard: StandardFooter,
): FooterFormValues {
  const headings = standard.words?.headings;
  const groups: FormGroup[] = saved.groups
    ? groupsOf(saved.groups)
    : [
        { heading: headings?.links ?? "", links: linksOf(saved.links ?? standard.links) },
        {
          heading: headings?.companyLinks ?? "",
          links: linksOf(saved.companyLinks ?? standard.companyLinks),
        },
      ];
  return {
    about: saved.about ?? "",
    phone: saved.contact?.phone ?? "",
    email: saved.contact?.email ?? "",
    address: saved.contact?.address ?? "",
    groups,
    social: socialOf(saved.social),
    pageLinks: linksOf(saved.pageLinks ?? []),
    copyright: saved.copyright ?? "",
  };
}

function socialOf(saved: SiteSettings["footer"]["social"]): SocialValues {
  return Object.fromEntries(
    FOOTER_SOCIAL_NETWORKS.map((key) => [key, saved?.[key] ?? ""]),
  ) as SocialValues;
}

export function footerPayloadOf(values: FooterFormValues): Record<string, unknown> {
  return {
    about: values.about,
    contact: { address: values.address, email: values.email, phone: values.phone },
    groups: groupsOf(values.groups),
    social: { ...values.social },
    pageLinks: linksOf(values.pageLinks),
    copyright: values.copyright,
  };
}

/** A link group's rows: the id the page keeps for the group and for each of its links. */
export interface GroupRows {
  id: string;
  links: readonly { id: string }[];
}

export interface GroupProblems {
  heading?: string;
  links?: Record<string, LinkRowProblems>;
}

export interface FooterProblems {
  about?: string;
  phone?: string;
  email?: string;
  address?: string;
  copyright?: string;
  groups?: Record<string, GroupProblems>;
  social?: Partial<Record<FooterSocialKey, string>>;
  pageLinks?: Record<string, LinkRowProblems>;
}

export function footerProblemsOf(
  problems: Problems,
  groupRows: readonly GroupRows[],
  pageRows: readonly { id: string }[] = [],
): FooterProblems {
  const one = (box: "about" | "phone" | "email" | "address" | "copyright") => {
    const message =
      box === "about" || box === "copyright" ? problems[box] : problems[`contact.${box}`];
    return message ? { [box]: message } : {};
  };
  const groups: Record<string, GroupProblems> = {};
  groupRows.forEach((group, place) => {
    const heading = problems[`groups.${place}.heading`];
    const links = linkProblemsOf(`groups\\.${place}\\.links`, problems, group.links);
    if (heading || Object.keys(links).length > 0) {
      groups[group.id] = {
        ...(heading ? { heading } : {}),
        ...(Object.keys(links).length > 0 ? { links } : {}),
      };
    }
  });
  const social: Partial<Record<FooterSocialKey, string>> = {};
  for (const key of FOOTER_SOCIAL_NETWORKS) {
    const message = problems[`social.${key}`];
    if (message) social[key] = message;
  }
  const pageLinks = linkProblemsOf("pageLinks", problems, pageRows);
  return {
    ...one("about"),
    ...one("address"),
    ...one("email"),
    ...one("phone"),
    ...one("copyright"),
    ...(Object.keys(groups).length > 0 ? { groups } : {}),
    ...(Object.keys(social).length > 0 ? { social } : {}),
    ...(Object.keys(pageLinks).length > 0 ? { pageLinks } : {}),
  };
}

export interface FooterPicture {
  brandName: string;
  about?: string;
  contacts: string[];
  /** The groups that would show: a heading and the labels of its filled links; a group with no links is left out. */
  groups: { heading: string; labels: string[] }[];
  /** The networks that have an address, in the footer's order. */
  social: FooterSocialKey[];
  /** The fixed Privacy, Terms and Refund policy labels, then the typed page links. */
  legalLabels?: string[];
  gstin?: string;
  copyright: string;
}

/** The small picture of the footer: the contact lines in the public order (address, phone, email), the groups, the networks and the line. */
export function footerPictureOf(values: FooterFormValues, standard: StandardFooter): FooterPicture {
  const about = values.about.trim();
  const labelsOf = (links: readonly FormLink[]) =>
    links.filter((link) => filled(link.label)).map((link) => link.label.trim());
  const groups = values.groups
    .map((group) => ({ heading: group.heading.trim(), labels: labelsOf(group.links) }))
    .filter((group) => group.labels.length > 0);
  const social = FOOTER_SOCIAL_NETWORKS.filter((key) => filled(values.social[key]));
  const legal = standard.words?.legalLabels;
  const legalLabels = [...(legal ?? []), ...labelsOf(values.pageLinks)];
  return {
    brandName: standard.brandName,
    ...(about ? { about } : {}),
    contacts: [values.address, values.phone, values.email]
      .map((line) => line.trim())
      .filter(Boolean),
    groups,
    social,
    copyright: values.copyright.trim() || standard.copyright,
    ...(legalLabels.length > 0 ? { legalLabels } : {}),
    ...(standard.words ? { gstin: standard.words.gstin } : {}),
  };
}

// --- hero --------------------------------------------------------------------------------------------------------

/** What the public hero shows when nothing is saved, as `buildHero` works it out (the headline can name the region). */
export interface StandardHero {
  title: string;
  subtitle: string;
}

export type HeroLayoutValue = "search_desk" | "split" | "conversational";

export interface HeroFormValues {
  eyebrow: string;
  title: string;
  subtitle: string;
  layout: HeroLayoutValue;
}

/** The standard hero from what `buildHero` returned for a hero with only the layout saved. */
export function standardHeroOf(model: { title: string; subtitle: string }): StandardHero {
  return { title: model.title, subtitle: model.subtitle };
}

/**
 * Where the Hero page's boxes start. The headline is needed (it cannot be left empty), so with none saved the box starts
 * on the headline visitors see today; saving it unchanged keeps that wording. The eyebrow and the subtitle start empty
 * when none is saved, and the picture shows the standard subtitle.
 */
export function heroFormOf(saved: SiteSettings["hero"], standard: StandardHero): HeroFormValues {
  return {
    eyebrow: saved.eyebrow ?? "",
    title: saved.title ?? standard.title,
    subtitle: saved.subtitle ?? "",
    layout: saved.layout,
  };
}

export function heroPayloadOf(values: HeroFormValues): Record<string, unknown> {
  return {
    eyebrow: values.eyebrow,
    title: values.title,
    subtitle: values.subtitle,
    layout: values.layout,
  };
}

export interface HeroProblems {
  eyebrow?: string;
  title?: string;
  subtitle?: string;
}

export function heroProblemsOf(problems: Problems): HeroProblems {
  return {
    ...(problems.eyebrow ? { eyebrow: problems.eyebrow } : {}),
    ...(problems.title ? { title: problems.title } : {}),
    ...(problems.subtitle ? { subtitle: problems.subtitle } : {}),
  };
}

export interface HeroPicture {
  title: string;
  subtitle: string;
  eyebrow?: string;
  layout: HeroLayoutValue;
}

/** The small picture of the hero: the typed words, or the standard ones where a box is empty (BR-81). */
export function heroPictureOf(values: HeroFormValues, standard: StandardHero): HeroPicture {
  const eyebrow = values.eyebrow.trim();
  return {
    title: values.title.trim() || standard.title,
    subtitle: values.subtitle.trim() || standard.subtitle,
    ...(eyebrow ? { eyebrow } : {}),
    layout: values.layout,
  };
}

// --- homepage ----------------------------------------------------------------------------------------------------

export const HOMEPAGE_SWITCHES = [
  "showFeatured",
  "showProjectTypes",
  "showDiscovery",
  "showWhyUs",
  "showCta",
] as const;

export type HomepageSwitch = (typeof HOMEPAGE_SWITCHES)[number];

/** A locality as the boxes hold it: all text as typed (the server reads the numbers). */
export interface LocalityFormRow {
  label: string;
  lat: string;
  lng: string;
  radiusKm: string;
}

export interface LocalityRowValue extends LocalityFormRow {
  id: string;
}

export type HomepageFormValues = Record<HomepageSwitch, boolean> & {
  localities: LocalityFormRow[];
  /** The order of the sections below the hero. */
  order: HomeSectionKey[];
};

/** Where the Homepage page's boxes start: the saved switches and localities (the defaults when nothing is saved). */
export function homepageFormOf(saved: SiteSettings["homepage"]): HomepageFormValues {
  return {
    showFeatured: saved.showFeatured,
    showProjectTypes: saved.showProjectTypes,
    showDiscovery: saved.showDiscovery,
    showWhyUs: saved.showWhyUs,
    showCta: saved.showCta,
    order: resolveHomeOrder(saved.order),
    localities: saved.localities.map((place) => ({
      label: place.label,
      lat: String(place.lat),
      lng: String(place.lng),
      radiusKm: String(place.radiusKm),
    })),
  };
}

export function localityRowsOf(
  localities: readonly LocalityFormRow[],
  prefix: string,
): LocalityRowValue[] {
  return localities.map((place, index) => ({ id: `${prefix}-${index + 1}`, ...place }));
}

export function homepagePayloadOf(
  values: Record<HomepageSwitch, boolean> & {
    localities: readonly LocalityFormRow[];
    order?: readonly HomeSectionKey[];
  },
): Record<string, unknown> {
  return {
    ...(values.order ? { order: [...values.order] } : {}),
    showFeatured: values.showFeatured,
    showProjectTypes: values.showProjectTypes,
    showDiscovery: values.showDiscovery,
    showWhyUs: values.showWhyUs,
    showCta: values.showCta,
    localities: values.localities.map((place) => ({
      label: place.label,
      lat: place.lat,
      lng: place.lng,
      radiusKm: place.radiusKm,
    })),
  };
}

export type LocalityProblems = Partial<Record<keyof LocalityFormRow, string>>;

/** The localities' problems, put on the row at the place the server names (`localities.2.lat`). */
export function localityProblemsOf(
  problems: Problems,
  rows: readonly { id: string }[],
): Record<string, LocalityProblems> {
  const found: Record<string, LocalityProblems> = {};
  for (const [path, message] of Object.entries(problems)) {
    const match = /^localities\.(\d+)\.(label|lat|lng|radiusKm)$/.exec(path);
    const place = match?.[1];
    const box = match?.[2] as keyof LocalityFormRow | undefined;
    const row = place === undefined ? undefined : rows[Number(place)];
    if (!row || !box) continue;
    found[row.id] = { ...found[row.id], [box]: message };
  }
  return found;
}

export type HomepageSectionKey =
  "hero" | "discovery" | "featured" | "projectTypes" | "whyUs" | "cta";

export interface HomepagePicture {
  sections: { key: HomepageSectionKey; on: boolean }[];
  tiles: string[];
}

/**
 * The small picture of the home page: the sections in the order of the page with their state and the locality tiles
 * (the home page's search bar has no locality chips since ADR-150). A locality section with no localities is drawn Off, as the public page
 * leaves out a section with nothing to show (FR-PUB-05).
 */
export function homepagePictureOf(values: {
  showFeatured: boolean;
  showProjectTypes: boolean;
  showDiscovery: boolean;
  showWhyUs: boolean;
  showCta: boolean;
  localities: readonly { label: string }[];
  order?: readonly HomeSectionKey[];
}): HomepagePicture {
  const labels = values.localities.map((place) => place.label.trim()).filter(Boolean);
  // Only the five sections with a switch are drawn (New launches and Newest show whenever they have something).
  const state: Partial<Record<HomeSectionKey, boolean>> = {
    discovery: values.showDiscovery && labels.length > 0,
    featured: values.showFeatured,
    projectTypes: values.showProjectTypes,
    whyUs: values.showWhyUs,
    cta: values.showCta,
  };
  const below = resolveHomeOrder(values.order).flatMap((key) => {
    const on = state[key];
    return on === undefined ? [] : [{ key: key as HomepageSectionKey, on }];
  });
  return { sections: [{ key: "hero", on: true }, ...below], tiles: labels };
}

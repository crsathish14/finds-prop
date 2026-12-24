import type { Translate } from "@/lib/format";
import type { AppRole } from "@/server/auth/session";
import type { FeatureFlags } from "./flags";
import type { ContentModule } from "./modules";
import type { FooterSocialKey, SiteSettings } from "./schemas";
import { FOOTER_SOCIAL_KEYS } from "./schemas";

/**
 * What the header, drawer, footer, bottom bar and account menu show (S4-T06), worked out from the
 * site content, the feature flags and the signed-in roles. Pure: no cookies, no database, so the
 * rules here are tested on their own and the components only lay the result out. Wording comes
 * from the message catalogue through `translate` (R-FE-21); the content team's own words (link
 * labels, the about text) are shown as they were saved.
 *
 * This file is imported by client islands in this feature, so it must stay free of server code.
 */

const AI_SEARCH_PATH = "/ai-search";

/** Routes that exist only while a flag is on (R-FE-17). A link to one is absent when it is off. */
const FLAGGED_ROUTES: { path: string; flag: keyof FeatureFlags }[] = [
  { path: AI_SEARCH_PATH, flag: "aiSearch" },
];

/**
 * Routes that belong to a content module (ADR-143). A link to one is absent from the header and the footer while the
 * module is switched off, whether it is a default link or one the content team saved, so no menu points at a page
 * that answers not-found. The module routes are the Blog, the FAQ and Careers.
 */
const MODULE_ROUTES: { path: string; module: ContentModule }[] = [
  { path: "/blog", module: "blog" },
  { path: "/faq", module: "faq" },
  { path: "/careers", module: "careers" },
];

/** Which content modules are switched on (the site content's `content_modules`). */
export type ModuleSwitches = Record<ContentModule, boolean>;

const ALL_MODULES_ON: ModuleSwitches = { blog: true, faq: true, careers: true };

export type NavLink = { label: string; href: string; accent?: boolean };

export type HeaderModel = {
  brandName: string;
  links: NavLink[];
  cta?: { label: string; href: string };
};

export type FooterLinkModel = {
  label: string;
  href: string;
  external?: boolean;
  newTabLabel?: string;
};

export type FooterContactModel = {
  kind: "address" | "phone" | "email";
  text: string;
  href?: string;
};

/** A footer link group: a heading and its links (ADR-261). */
export type FooterGroupModel = { heading: string; links: FooterLinkModel[] };

/** One social network with an address, shown as an icon; `label` is the spoken name ("Find Prop on Facebook"). */
export type FooterSocialModel = { key: FooterSocialKey; href: string; label: string };

export type FooterModel = {
  brandName: string;
  about?: string;
  columnHeading: string;
  links: FooterLinkModel[];
  companyHeading: string;
  companyLinks: FooterLinkModel[];
  /** Today's Explore and Company lists as groups, in that order; a group with no links is left out. */
  groups: FooterGroupModel[];
  /** The networks the admin gave an address for, in a fixed order. */
  social: FooterSocialModel[];
  contacts: FooterContactModel[];
  legalLinks: { label: string; href: string }[];
  /** The admin's own page links, shown beside the fixed legal links. */
  pageLinks: FooterLinkModel[];
  copyright: string;
  /** The business's GST number line, shown beside the legal links. */
  gstin: string;
};

export type BottomBarKey = "home" | "search" | "ai" | "post" | "saved" | "me";

export type BottomBarModel = {
  navLabel: string;
  items: {
    key: BottomBarKey;
    label: string;
    href: string;
    raised?: boolean;
    /** The copper-tint disc of the AI tab (ADD-17). */
    accent?: boolean;
    /** The spoken name when it differs from the short label ("AI" is read as "AI Search"). */
    ariaLabel?: string;
  }[];
};

export type AccountEntryKey =
  | "savedHomes"
  | "myListings"
  | "enquiriesReceived"
  | "myEnquiries"
  | "postProperty"
  | "builderPortal"
  | "adminPortal";

export type AccountMenuModel = {
  roleLabel?: string;
  roleTone: "default" | "admin";
  groups: {
    label?: string;
    entries: { key: AccountEntryKey; label: string; href: string }[];
  }[];
  /** Where Sign out takes the person: customers to the home page, staff to their own sign-in page. */
  signOutDestination: string;
};

/** The part of an address before any query or fragment, without a trailing slash, in lower case. */
function pathOf(href: string): string {
  const [path = ""] = href.split(/[?#]/, 1);
  const trimmed = path.replace(/\/+$/, "");
  return (trimmed === "" ? "/" : trimmed).toLowerCase();
}

/** False for a link to a route whose flag is off. Addresses on other sites are never flagged. */
export function isRouteEnabled(
  href: string,
  flags: FeatureFlags,
  modules: ModuleSwitches = ALL_MODULES_ON,
): boolean {
  if (!href.startsWith("/")) return true;
  const path = pathOf(href);
  const under = (route: { path: string }) =>
    path === route.path || path.startsWith(`${route.path}/`);
  return (
    !FLAGGED_ROUTES.some((route) => !flags[route.flag] && under(route)) &&
    !MODULE_ROUTES.some((route) => !modules[route.module] && under(route))
  );
}

export function resolveBrandName(header: SiteSettings["header"], translate: Translate): string {
  return header.name ?? translate("site.brandName");
}

/** What the header shows when the content team has never saved links (BR-81, ADR-242). */
function defaultNavigation(translate: Translate): { label: string; href: string }[] {
  return [
    // Buy and Rent share an address until the search page defines its filters (S4-T04).
    { label: translate("site.nav.buy"), href: "/resale-and-rent" },
    { label: translate("site.nav.rent"), href: "/resale-and-rent" },
    { label: translate("site.nav.projects"), href: "/projects" },
    { label: translate("site.nav.aiSearch"), href: AI_SEARCH_PATH },
    { label: translate("site.nav.blog"), href: "/blog" },
    { label: translate("site.nav.faq"), href: "/faq" },
    { label: translate("site.nav.contact"), href: "/contact" },
  ];
}

export function buildHeader(
  header: SiteSettings["header"],
  flags: FeatureFlags,
  translate: Translate,
  modules: ModuleSwitches = ALL_MODULES_ON,
): HeaderModel {
  // A header that never saved links shows the standard ones; a saved empty list shows none (ADR-242).
  const source = header.links ?? defaultNavigation(translate);
  const links = source
    .filter((link) => isRouteEnabled(link.href, flags, modules))
    .map((link) => ({
      label: link.label,
      href: link.href,
      ...(pathOf(link.href) === AI_SEARCH_PATH ? { accent: true } : {}),
    }));
  // No button saved: the standard Post property button. A saved `null` means no button.
  const cta =
    header.cta === undefined
      ? { label: translate("site.header.postProperty"), href: "/post-property" }
      : header.cta;
  return {
    brandName: resolveBrandName(header, translate),
    links,
    ...(cta && isRouteEnabled(cta.href, flags, modules) ? { cta } : {}),
  };
}

/** What the footer shows when the content team has never saved links (BR-81, ADR-242). */
function defaultFooterLinks(translate: Translate): { label: string; href: string }[] {
  return [
    { label: translate("site.footer.linkBuy"), href: "/resale-and-rent" },
    { label: translate("site.footer.linkRent"), href: "/resale-and-rent" },
    { label: translate("site.footer.linkProjects"), href: "/projects" },
    { label: translate("site.footer.linkAiSearch"), href: AI_SEARCH_PATH },
    { label: translate("site.footer.linkContact"), href: "/contact" },
    { label: translate("site.footer.linkPost"), href: "/post-property" },
  ];
}

/** What the Company column shows when the content team has never saved links for it (BR-81, ADR-242). */
function defaultCompanyLinks(translate: Translate): { label: string; href: string }[] {
  return [
    { label: translate("site.footer.linkBlog"), href: "/blog" },
    { label: translate("site.footer.linkFaq"), href: "/faq" },
    { label: translate("site.footer.linkCareers"), href: "/careers" },
  ];
}

/** A dialable `tel:` address, or nothing if the saved text does not look like a phone number. */
function telephoneHref(phone: string): string | undefined {
  const dialable = phone.replace(/[^\d+]/g, "");
  return /^\+?\d{5,}$/.test(dialable) ? `tel:${dialable}` : undefined;
}

/** The address, phone and email the content team set, in that order; a line that is not set is absent. */
export function buildFooterContacts(
  footer: Pick<SiteSettings["footer"], "contact">,
): FooterContactModel[] {
  const contacts: FooterContactModel[] = [];
  const { address, phone, email } = footer.contact ?? {};
  if (address) contacts.push({ kind: "address", text: address });
  if (phone) {
    const href = telephoneHref(phone);
    contacts.push({ kind: "phone", text: phone, ...(href ? { href } : {}) });
  }
  if (email) contacts.push({ kind: "email", text: email, href: `mailto:${email}` });
  return contacts;
}

/** The business's GST number, fixed in code at the owner's request (1 Dec 2026, WEB-BL-015). */
export const GSTIN = "33EWFPP3165J1ZA";

export function buildFooter(
  settings: Pick<SiteSettings, "header" | "footer">,
  flags: FeatureFlags,
  translate: Translate,
  year: number,
  modules: ModuleSwitches = ALL_MODULES_ON,
): FooterModel {
  const { footer } = settings;
  const brandName = resolveBrandName(settings.header, translate);
  const toModel = (link: { label: string; href: string }): FooterLinkModel => {
    if (link.href.startsWith("/")) return { label: link.label, href: link.href };
    return {
      label: link.label,
      href: link.href,
      external: true,
      newTabLabel: translate("common.opensInNewTab"),
    };
  };
  const shown = (
    saved: readonly { label: string; href: string }[] | undefined,
    standard: { label: string; href: string }[],
  ) =>
    // Absent means never saved: the standard links. A saved empty list shows none (ADR-242).
    (saved ?? standard).filter((link) => isRouteEnabled(link.href, flags, modules)).map(toModel);
  const links = shown(footer.links, defaultFooterLinks(translate));
  const companyLinks = shown(footer.companyLinks, defaultCompanyLinks(translate));
  const columnHeading = translate("site.footer.exploreHeading");
  const companyHeading = translate("site.footer.companyHeading");
  // Saved groups are all there is (an empty list shows none); with none saved, today's two lists are the groups (ADR-267).
  const groups = (
    footer.groups
      ? footer.groups.map((group) => ({
          heading: group.heading,
          links: shown(group.links, []),
        }))
      : [
          { heading: columnHeading, links },
          { heading: companyHeading, links: companyLinks },
        ]
  ).filter((group) => group.links.length > 0);
  const social = FOOTER_SOCIAL_KEYS.flatMap((key) => {
    const href = footer.social?.[key];
    return href
      ? [
          {
            key,
            href,
            label: translate("site.footer.socialLabel", {
              brandName,
              platform: translate(`site.footer.social.${key}`),
            }),
          },
        ]
      : [];
  });

  return {
    brandName,
    ...(footer.about ? { about: footer.about } : {}),
    columnHeading,
    links,
    companyHeading,
    companyLinks,
    groups,
    social,
    contacts: buildFooterContacts(footer),
    legalLinks: [
      { label: translate("site.footer.privacy"), href: "/privacy" },
      { label: translate("site.footer.terms"), href: "/terms" },
      { label: translate("site.footer.refund"), href: "/refund-policy" },
    ],
    pageLinks: shown(footer.pageLinks, []),
    copyright: footer.copyright ?? translate("site.footer.copyright", { year }),
    gstin: translate("site.footer.gstin", { gstin: GSTIN }),
  };
}

/**
 * The phone bottom bar. With the AI chat off it is the approved bar: Home, Search, Post (raised),
 * Saved, Me. With the chat on (ADD-17) it is Home, Search, AI, Post, Me: the AI tab is the centre,
 * Post is a normal tab beside it and Saved leaves the bar (saved homes stay in the account menu).
 */
export function buildBottomBar(translate: Translate, flags: FeatureFlags): BottomBarModel {
  const home = { key: "home", label: translate("site.bottomBar.home"), href: "/" } as const;
  const search = {
    key: "search",
    label: translate("site.bottomBar.search"),
    href: "/resale-and-rent",
  } as const;
  const me = { key: "me", label: translate("site.bottomBar.me"), href: "/dashboard" } as const;
  const post = {
    key: "post",
    label: translate("site.bottomBar.post"),
    href: "/post-property",
  } as const;
  const items: BottomBarModel["items"] = flags.aiSearch
    ? [
        home,
        search,
        {
          key: "ai",
          label: translate("site.bottomBar.ai"),
          href: AI_SEARCH_PATH,
          accent: true,
          ariaLabel: translate("site.nav.aiSearch"),
        },
        post,
        me,
      ]
    : [
        home,
        search,
        { ...post, raised: true },
        {
          key: "saved",
          label: translate("site.bottomBar.saved"),
          href: "/dashboard?tab=saved",
        },
        me,
      ];
  return { navLabel: translate("site.bottomBar.navLabel"), items };
}

/** The pages that show the bottom bar (navigation doc, section 6). Everything else hides it. */
const BOTTOM_BAR_PAGES = new Set([
  "/",
  "/resale-and-rent",
  "/projects",
  "/compare",
  "/ai-search",
  "/contact",
  "/dashboard",
]);

export function isBottomBarVisible(pathname: string): boolean {
  return BOTTOM_BAR_PAGES.has(pathOf(pathname));
}

/** Pages where a "come back here" address makes no sense: the sign-in pages themselves and home. */
const NO_RETURN_PREFIXES = ["/auth", "/builder/login", "/admin/login", "/reset-password"];

/**
 * The header's Sign in link: the sign-in page, asking to return to this page afterwards (the
 * page address only, never its query, which could hold something private). Sign-in itself checks
 * the address again (BR-06); this only decides whether to send one.
 */
export function signInHref(pathname: string): string {
  const path = pathOf(pathname);
  const isReturnable =
    path !== "/" &&
    !NO_RETURN_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
  return isReturnable
    ? `/auth?redirect=${encodeURIComponent(pathname.split(/[?#]/, 1)[0] ?? "")}`
    : "/auth";
}

/** Which bottom-bar item is the current page. Saved is not told apart from Me until tabs are read. */
export function bottomBarCurrentKey(pathname: string): BottomBarKey | undefined {
  const path = pathOf(pathname);
  if (path === "/") return "home";
  if (path === "/resale-and-rent") return "search";
  if (path === AI_SEARCH_PATH) return "ai";
  if (path === "/dashboard") return "me";
  return undefined;
}

/**
 * Marks the one link that is the current page: the longest address that is the page or contains it,
 * the first of them when two share an address (Buy and Rent, until search filters exist). Links
 * that are not on this site never match.
 */
export function markCurrent<Item extends { href: string }>(
  items: Item[],
  pathname: string,
): (Item & { current?: boolean })[] {
  const page = pathOf(pathname);
  let winner = -1;
  let winnerLength = -1;
  items.forEach((item, index) => {
    if (!item.href.startsWith("/")) return;
    const path = pathOf(item.href);
    const matches = path === page || (path !== "/" && page.startsWith(`${path}/`));
    if (matches && path.length > winnerLength) {
      winner = index;
      winnerLength = path.length;
    }
  });
  return items.map((item, index) => (index === winner ? { ...item, current: true } : item));
}

export function buildAccountMenu(
  access: { roles: readonly AppRole[]; builderId: string | null },
  translate: Translate,
): AccountMenuModel {
  const isAdmin = access.roles.includes("super_admin");
  // An agent signs in at the builder page too (an agent is a builder with a type).
  const isStaffBuilder = access.roles.includes("builder") || access.roles.includes("agent");
  const hasBuilderPortal = access.roles.includes("builder") && access.builderId !== null;

  const workspaces: AccountMenuModel["groups"][number]["entries"] = [];
  if (hasBuilderPortal) {
    workspaces.push({
      key: "builderPortal",
      label: translate("site.account.builderPortal"),
      href: "/builder/dashboard",
    });
  }
  if (isAdmin) {
    workspaces.push({
      key: "adminPortal",
      label: translate("site.account.adminPortal"),
      href: "/admin/dashboard",
    });
  }

  const groups: AccountMenuModel["groups"] = [
    {
      label: translate("site.account.dashboardHeading"),
      entries: [
        {
          key: "savedHomes",
          label: translate("site.account.savedHomes"),
          href: "/dashboard?tab=saved",
        },
        {
          key: "myListings",
          label: translate("site.account.myListings"),
          href: "/dashboard?tab=listings",
        },
        {
          key: "enquiriesReceived",
          label: translate("site.account.enquiriesReceived"),
          href: "/dashboard?tab=received",
        },
        {
          key: "myEnquiries",
          label: translate("site.account.myEnquiries"),
          href: "/dashboard?tab=sent",
        },
      ],
    },
    {
      entries: [
        {
          key: "postProperty",
          label: translate("site.account.postProperty"),
          href: "/post-property",
        },
      ],
    },
  ];
  if (workspaces.length > 0) {
    groups.push({ label: translate("site.account.workspacesHeading"), entries: workspaces });
  }

  let signOutDestination = "/";
  if (isAdmin) signOutDestination = "/admin/login";
  else if (isStaffBuilder) signOutDestination = "/builder/login";

  return {
    ...(isAdmin
      ? { roleLabel: translate("site.account.roleAdmin") }
      : hasBuilderPortal
        ? { roleLabel: translate("site.account.roleBuilder") }
        : {}),
    roleTone: isAdmin ? "admin" : "default",
    groups,
    signOutDestination,
  };
}

/** The letters shown in the avatar: the first letters of the first and last words, or empty. */
export function initialsFrom(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  const first = words[0];
  if (first === undefined) return "";
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  const letters = [first, last].map((word) =>
    word === undefined ? "" : (Array.from(word)[0] ?? ""),
  );
  return letters.join("").toLocaleUpperCase("en-IN");
}

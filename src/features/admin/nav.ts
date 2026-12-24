import type { Translate } from "@/lib/format";

/**
 * The admin portal's sidebar as plain data (S6-T04, FR-ADM-02): the groups and links of the approved admin
 * navigation (UX assets, portal shell), with their words already looked up. No framework and no icons here, so it
 * can be tested alone and crosses from the server to the client shell as it is; the shell turns an icon name into
 * the drawing. Only Listings is a finished page so far; the others open their placeholders.
 */

export type AdminIconName =
  | "dashboard"
  | "listings"
  | "projects"
  | "units"
  | "builders"
  | "leads"
  | "forms"
  | "crm"
  | "header"
  | "hero"
  | "homepage"
  | "footer"
  | "blog"
  | "faq"
  | "careers"
  | "insights"
  | "profile"
  | "feedback";

export type AdminNavItem = {
  key: string;
  href: string;
  label: string;
  icon: AdminIconName;
  /** A number shown beside the label, left out when there is none (zero is none). */
  count?: number;
};

export type AdminNavGroup = { label?: string; items: AdminNavItem[] };

/** The groups in the order of the approved navigation. Literal message keys, so the messages check sees them. */
export function buildAdminNav(
  translate: Translate,
  pendingListings: number,
  feedbackNotReviewed = 0,
  /** Buyer interest (ADR-226): the page is listed under Leads only while FLAG_BUYER_INTEREST is on. */
  buyerInterest = false,
  /** Leads waiting in the Lead inbox for the admin to send (ADR-229), the number beside Leads. */
  leadsWaiting = 0,
): AdminNavGroup[] {
  return [
    {
      items: [
        {
          key: "overview",
          href: "/admin/dashboard",
          label: translate("admin.nav.overview"),
          icon: "dashboard",
        },
      ],
    },
    {
      label: translate("admin.nav.moderation"),
      items: [
        {
          key: "listings",
          href: "/admin/listings",
          label: translate("admin.nav.listings"),
          icon: "listings",
          ...(pendingListings > 0 ? { count: pendingListings } : {}),
        },
        {
          key: "projects",
          href: "/admin/projects",
          label: translate("admin.nav.projects"),
          icon: "projects",
        },
      ],
    },
    {
      label: translate("admin.nav.inventory"),
      items: [
        { key: "units", href: "/admin/units", label: translate("admin.nav.units"), icon: "units" },
        {
          key: "projectFields",
          href: "/admin/project-fields",
          label: translate("admin.nav.projectFields"),
          icon: "projects",
        },
        {
          key: "primeProjects",
          href: "/admin/prime-projects",
          label: translate("admin.nav.primeProjects"),
          icon: "projects",
        },
        {
          key: "builders",
          href: "/admin/builders",
          label: translate("admin.nav.builders"),
          icon: "builders",
        },
      ],
    },
    {
      label: translate("admin.nav.leadsAndCrm"),
      items: [
        {
          key: "leads",
          href: "/admin/leads",
          label: translate("admin.nav.leads"),
          icon: "leads",
          ...(leadsWaiting > 0 ? { count: leadsWaiting } : {}),
        },
        ...(buyerInterest
          ? [
              {
                key: "buyerInterest",
                href: "/admin/buyer-interest",
                label: translate("admin.nav.buyerInterest"),
                icon: "leads" as const,
              },
            ]
          : []),
        { key: "forms", href: "/admin/forms", label: translate("admin.nav.forms"), icon: "forms" },
        { key: "crm", href: "/admin/crm", label: translate("admin.nav.crm"), icon: "crm" },
        {
          key: "feedback",
          href: "/admin/feedback",
          label: translate("admin.nav.feedback"),
          icon: "feedback",
          ...(feedbackNotReviewed > 0 ? { count: feedbackNotReviewed } : {}),
        },
      ],
    },
    {
      label: translate("admin.nav.content"),
      items: [
        { key: "blog", href: "/admin/blog", label: translate("admin.nav.blog"), icon: "blog" },
        { key: "faq", href: "/admin/faq", label: translate("admin.nav.faq"), icon: "faq" },
        {
          key: "careers",
          href: "/admin/careers",
          label: translate("admin.nav.careers"),
          icon: "careers",
        },
        {
          key: "emails",
          href: "/admin/emails",
          label: translate("admin.nav.emails"),
          icon: "forms",
        },
      ],
    },
    {
      label: translate("admin.nav.siteContent"),
      items: [
        {
          key: "header",
          href: "/admin/header",
          label: translate("admin.nav.header"),
          icon: "header",
        },
        { key: "hero", href: "/admin/hero", label: translate("admin.nav.hero"), icon: "hero" },
        {
          key: "homepage",
          href: "/admin/homepage",
          label: translate("admin.nav.homepage"),
          icon: "homepage",
        },
        {
          key: "top-developers",
          href: "/admin/top-developers",
          label: translate("admin.nav.topDevelopers"),
          icon: "builders",
        },
        {
          key: "sponsored-builders",
          href: "/admin/sponsored-builders",
          label: translate("admin.nav.sponsoredBuilders"),
          icon: "builders",
        },
        {
          key: "sponsor-report",
          href: "/admin/sponsor-report",
          label: translate("admin.nav.sponsorReport"),
          icon: "insights",
        },
        {
          key: "ai-assistant",
          href: "/admin/ai-assistant",
          label: translate("admin.nav.aiAssistant"),
          icon: "insights",
        },
        {
          key: "ai-problems",
          href: "/admin/ai-problems",
          label: translate("admin.nav.aiProblems"),
          icon: "feedback",
        },
        {
          key: "ai-usage",
          href: "/admin/ai-usage",
          label: translate("admin.nav.aiUsage"),
          icon: "insights",
        },
        {
          key: "footer",
          href: "/admin/footer",
          label: translate("admin.nav.footer"),
          icon: "footer",
        },
        {
          key: "search-links",
          href: "/admin/search-links",
          label: translate("admin.nav.searchLinks"),
          icon: "footer",
        },
        {
          key: "disclaimers",
          href: "/admin/disclaimers",
          label: translate("admin.nav.disclaimers"),
          icon: "footer",
        },
        {
          key: "privacy",
          href: "/admin/privacy",
          label: translate("admin.nav.privacy"),
          icon: "footer",
        },
        {
          key: "terms",
          href: "/admin/terms",
          label: translate("admin.nav.terms"),
          icon: "footer",
        },
        {
          key: "refund",
          href: "/admin/refund",
          label: translate("admin.nav.refund"),
          icon: "footer",
        },
      ],
    },
  ];
}

/**
 * The link of the page the admin is on: the one whose address is the page's, or the longest one the page sits
 * under (a project's edit page is under Projects). None when the page is not in the navigation.
 */
export function currentNavHref(
  groups: AdminNavGroup[],
  pathname: string | undefined,
): string | null {
  if (!pathname) return null;
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  let best: string | null = null;
  for (const group of groups) {
    for (const item of group.items) {
      const under = path === item.href || path.startsWith(`${item.href}/`);
      if (under && (best === null || item.href.length > best.length)) best = item.href;
    }
  }
  return best;
}

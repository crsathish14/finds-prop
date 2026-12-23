import { describe, expect, it } from "vitest";
import messages from "@/i18n/messages/en.json";
import {
  bottomBarCurrentKey,
  buildAccountMenu,
  buildBottomBar,
  buildFooter,
  buildFooterContacts,
  buildHeader,
  initialsFrom,
  isBottomBarVisible,
  isRouteEnabled,
  markCurrent,
  signInHref,
} from "../chrome";
import { SITE_DEFAULTS } from "../defaults";
import type { FeatureFlags } from "../flags";

/** Reads the real catalogue, so a renamed key fails here and not on a page. */
function translate(key: string, values?: Record<string, string | number>): string {
  let node: unknown = messages;
  for (const part of key.split(".")) node = (node as Record<string, unknown>)[part];
  if (typeof node !== "string") throw new Error(`missing message ${key}`);
  return node.replace(/\{(\w+)\}/g, (_match, name: string) => String(values?.[name] ?? ""));
}

const flagsOff: FeatureFlags = {
  aiSearch: false,
  mapView: false,
  pgListings: false,
  buyerInterest: false,
  explore3d: false,
  builderAi: false,
};
const flagsOn: FeatureFlags = { ...flagsOff, aiSearch: true };

describe("UT-site-chrome: feature flags and links (R-FE-17)", () => {
  it("drops a link to the AI search page while its flag is off, however it is written", () => {
    for (const href of ["/ai-search", "/ai-search/", "/AI-Search?q=x", "/ai-search/results#top"]) {
      expect(isRouteEnabled(href, flagsOff)).toBe(false);
      expect(isRouteEnabled(href, flagsOn)).toBe(true);
    }
  });

  it("keeps links to other pages and to other sites", () => {
    expect(isRouteEnabled("/ai-searching", flagsOff)).toBe(true);
    expect(isRouteEnabled("/projects", flagsOff)).toBe(true);
    expect(isRouteEnabled("https://example.org/ai-search", flagsOff)).toBe(true);
  });
});

describe("UT-site-chrome: header", () => {
  it("shows the catalogue's navigation when the content team saved no links (BR-81)", () => {
    const header = buildHeader(SITE_DEFAULTS.header, flagsOn, translate);
    expect(header.links.map((link) => link.label)).toEqual([
      "Buy",
      "Rent",
      "Projects",
      "AI Search",
      "Blog",
      "FAQ",
      "Contact",
    ]);
    expect(header.brandName).toBe("findsprop");
    expect(header.cta).toEqual({ label: "Post property", href: "/post-property" });
  });

  it("gives the AI Search link the accent, and removes it while the flag is off", () => {
    const on = buildHeader(SITE_DEFAULTS.header, flagsOn, translate);
    expect(on.links.find((link) => link.href === "/ai-search")?.accent).toBe(true);
    expect(on.links.filter((link) => link.accent)).toHaveLength(1);

    const off = buildHeader(SITE_DEFAULTS.header, flagsOff, translate);
    expect(off.links.map((link) => link.label)).toEqual([
      "Buy",
      "Rent",
      "Projects",
      "Blog",
      "FAQ",
      "Contact",
    ]);
  });

  it("uses the saved links whole instead of the defaults, and still applies the flags", () => {
    const header = buildHeader(
      {
        name: "Nest Finder",
        links: [
          { label: "Homes", href: "/resale-and-rent" },
          { label: "Ask", href: "/ai-search" },
        ],
        cta: { label: "List a home", href: "/post-property" },
      },
      flagsOff,
      translate,
    );
    expect(header).toEqual({
      brandName: "Nest Finder",
      links: [{ label: "Homes", href: "/resale-and-rent" }],
      cta: { label: "List a home", href: "/post-property" },
    });
  });

  it("leaves out a call to action that points at a route whose flag is off", () => {
    const header = buildHeader(
      { links: [], cta: { label: "Ask", href: "/ai-search" } },
      flagsOff,
      translate,
    );
    expect(header.cta).toBeUndefined();
  });
});

describe("UT-site-chrome: a saved empty header differs from a header never saved (ADR-242, BR-81)", () => {
  it("shows no links when the saved list is empty, and no button when the saved button is null", () => {
    const header = buildHeader({ links: [], cta: null }, flagsOn, translate);
    expect(header.links).toEqual([]);
    expect(header.cta).toBeUndefined();
  });

  it("still names the site with the default name when the name is not saved", () => {
    expect(buildHeader({ links: [], cta: null }, flagsOn, translate).brandName).toBe("findsprop");
    expect(buildHeader({ name: "Nest Finder", links: [] }, flagsOn, translate).brandName).toBe(
      "Nest Finder",
    );
  });

  it("clears the links and the button independently", () => {
    const linksOnly = buildHeader({ links: [] }, flagsOn, translate);
    expect(linksOnly.links).toEqual([]);
    expect(linksOnly.cta).toEqual({ label: "Post property", href: "/post-property" });

    const buttonOnly = buildHeader({ cta: null }, flagsOn, translate);
    expect(buttonOnly.links).toHaveLength(7);
    expect(buttonOnly.cta).toBeUndefined();
  });

  it("shows the standard links and the standard button when neither was ever saved", () => {
    const header = buildHeader({}, flagsOn, translate);
    expect(header.links).toHaveLength(7);
    expect(header.cta).toEqual({ label: "Post property", href: "/post-property" });
  });

  it("shows no links when the module and flag switches would have hidden every saved one", () => {
    const header = buildHeader({ links: [{ label: "Help", href: "/faq" }] }, flagsOff, translate, {
      blog: true,
      faq: false,
      careers: true,
    });
    expect(header.links).toEqual([]);
  });
});

describe("UT-site-chrome: current page", () => {
  const items = [
    { href: "/resale-and-rent" },
    { href: "/resale-and-rent" },
    { href: "/projects" },
    { href: "/contact" },
    { href: "https://example.org/projects" },
  ];

  it("marks one link, the first of two that share an address", () => {
    const marked = markCurrent(items, "/resale-and-rent");
    expect(marked.map((item) => item.current)).toEqual([
      true,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("marks the section a deeper page belongs to, and nothing on an unrelated page", () => {
    expect(markCurrent(items, "/projects/green-acres-ab12cd")[2]?.current).toBe(true);
    expect(markCurrent(items, "/projectsX").some((item) => item.current)).toBe(false);
    expect(markCurrent(items, "/").some((item) => item.current)).toBe(false);
  });

  it("prefers the longest match and ignores a trailing slash", () => {
    const nested = [{ href: "/dashboard" }, { href: "/dashboard/saved" }];
    expect(markCurrent(nested, "/dashboard/saved/").map((item) => item.current)).toEqual([
      undefined,
      true,
    ]);
  });

  it("treats the home link as the home page only", () => {
    const home = [{ href: "/" }, { href: "/contact" }];
    expect(markCurrent(home, "/").map((item) => item.current)).toEqual([true, undefined]);
    expect(markCurrent(home, "/contact").map((item) => item.current)).toEqual([undefined, true]);
  });
});

describe("UT-site-chrome: footer", () => {
  const year = 2026;

  it("shows the catalogue's links, the legal links and the copyright line when nothing is saved", () => {
    const footer = buildFooter(SITE_DEFAULTS, flagsOff, translate, year);
    expect(footer.columnHeading).toBe("Explore");
    expect(footer.links.map((link) => link.label)).toEqual([
      "Buy a home",
      "Rent a home",
      "New projects",
      "Contact us",
      "Post a property",
    ]);
    expect(footer.companyHeading).toBe("Company");
    expect(footer.companyLinks.map((link) => link.label)).toEqual(["Blog", "FAQ", "Careers"]);
    expect(footer.legalLinks.map((link) => link.href)).toEqual([
      "/privacy",
      "/terms",
      "/refund-policy",
    ]);
    expect(footer.copyright).toBe("© 2026 | All rights reserved.");
    expect(footer.gstin).toBe("GSTIN: 33EWFPP3165J1ZA");
    expect(footer.about).toBeUndefined();
    expect(footer.contacts).toEqual([]);
  });

  it("turns the two lists into groups in order, and leaves out an empty group", () => {
    const standard = buildFooter(SITE_DEFAULTS, flagsOff, translate, year);
    expect(standard.groups.map((group) => group.heading)).toEqual(["Explore", "Company"]);
    expect(standard.groups[0]?.links).toEqual(standard.links);
    expect(standard.groups[1]?.links).toEqual(standard.companyLinks);

    const onlyCompany = buildFooter(
      { header: {}, footer: { links: [] } },
      flagsOff,
      translate,
      year,
    );
    expect(onlyCompany.groups.map((group) => group.heading)).toEqual(["Company"]);
    const none = buildFooter(
      { header: {}, footer: { links: [], companyLinks: [] } },
      flagsOff,
      translate,
      year,
    );
    expect(none.groups).toEqual([]);
  });

  it("shows only the saved groups once groups were saved, and ignores the old lists then (ADR-263)", () => {
    const footer = buildFooter(
      {
        header: {},
        footer: {
          links: [{ label: "Old", href: "/old" }],
          groups: [
            { heading: "Areas", links: [{ label: "OMR", href: "/omr" }] },
            { heading: "Hidden", links: [{ label: "AI", href: "/ai-search" }] },
            { heading: "Empty", links: [] },
            { heading: "Partner", links: [{ label: "Site", href: "https://partner.example" }] },
          ],
        },
      },
      flagsOff,
      translate,
      year,
    );
    // A group with no links left (empty, or only links to a switched-off page) is not shown.
    expect(footer.groups.map((group) => group.heading)).toEqual(["Areas", "Partner"]);
    expect(footer.groups[1]?.links[0]).toMatchObject({
      external: true,
      newTabLabel: "(opens in a new tab)",
    });
    const savedEmpty = buildFooter(
      { header: {}, footer: { groups: [] } },
      flagsOff,
      translate,
      year,
    );
    expect(savedEmpty.groups).toEqual([]);
  });

  it("lists the networks that have an address in a fixed order, named by the brand, and the page links", () => {
    const footer = buildFooter(
      {
        header: { name: "Find Prop" },
        footer: {
          social: {
            whatsapp: "https://wa.me/910000000000",
            facebook: "https://facebook.com/findprop",
            twitter: "https://x.com/findprop",
          },
          pageLinks: [
            { label: "Sitemap", href: "/sitemap" },
            { label: "Press", href: "https://press.example" },
          ],
        },
      },
      flagsOff,
      translate,
      year,
    );
    expect(footer.social.map((entry) => entry.key)).toEqual(["facebook", "twitter", "whatsapp"]);
    expect(footer.social.map((entry) => entry.label)).toEqual([
      "Find Prop on Facebook",
      "Find Prop on X",
      "Find Prop on WhatsApp",
    ]);
    expect(footer.pageLinks.map((link) => link.href)).toEqual([
      "/sitemap",
      "https://press.example",
    ]);
    // The fixed legal links stay as they are.
    expect(footer.legalLinks.map((link) => link.label)).toEqual([
      "Privacy",
      "Terms",
      "Refund policy",
    ]);
    expect(buildFooter(SITE_DEFAULTS, flagsOff, translate, year).social).toEqual([]);
  });

  it("keeps Buy and Rent as two separate links even though they share an address", () => {
    const labels = buildFooter(SITE_DEFAULTS, flagsOff, translate, year).groups[0]?.links.filter(
      (link) => link.href === "/resale-and-rent",
    );
    expect(labels?.map((link) => link.label)).toEqual(["Buy a home", "Rent a home"]);
  });

  it("uses the saved Company links, and leaves out a link whose module is off", () => {
    const saved = {
      ...SITE_DEFAULTS,
      footer: {
        links: [],
        companyLinks: [
          { label: "About us", href: "/about" },
          { label: "Our blog", href: "/blog" },
        ],
      },
    };
    expect(
      buildFooter(saved, flagsOff, translate, year).companyLinks.map((link) => link.label),
    ).toEqual(["About us", "Our blog"]);
    expect(
      buildFooter(saved, flagsOff, translate, year, {
        blog: false,
        faq: true,
        careers: true,
      }).companyLinks.map((link) => link.label),
    ).toEqual(["About us"]);
  });

  it("shows nothing in either column when the saved lists are empty, and the standard ones when never saved (ADR-242)", () => {
    const cleared = buildFooter(
      { header: {}, footer: { links: [], companyLinks: [] } },
      flagsOn,
      translate,
      year,
    );
    expect(cleared.links).toEqual([]);
    expect(cleared.companyLinks).toEqual([]);
    // The rest of the footer is untouched.
    expect(cleared.legalLinks).toHaveLength(3);
    expect(cleared.copyright).toBe("© 2026 | All rights reserved.");

    const never = buildFooter({ header: {}, footer: {} }, flagsOn, translate, year);
    expect(never.links.length).toBeGreaterThan(0);
    expect(never.companyLinks.map((link) => link.label)).toEqual(["Blog", "FAQ", "Careers"]);
  });

  it("clears the Explore links and the Company links independently (ADR-242)", () => {
    const exploreOnly = buildFooter(
      { header: {}, footer: { links: [] } },
      flagsOff,
      translate,
      year,
    );
    expect(exploreOnly.links).toEqual([]);
    expect(exploreOnly.companyLinks).toHaveLength(3);

    const companyOnly = buildFooter(
      { header: {}, footer: { companyLinks: [] } },
      flagsOff,
      translate,
      year,
    );
    expect(companyOnly.links.length).toBeGreaterThan(0);
    expect(companyOnly.companyLinks).toEqual([]);
  });

  it("brings the AI search link back when its flag is on", () => {
    const footer = buildFooter(SITE_DEFAULTS, flagsOn, translate, year);
    expect(footer.links.map((link) => link.label)).toContain("AI search");
  });

  it("builds the contact lines, with a dialling link only for a usable phone number", () => {
    const withPhone = buildFooter(
      {
        ...SITE_DEFAULTS,
        footer: {
          links: [],
          contact: { address: "1 Sample Road", phone: "+91 44 0000 0000", email: "hi@example.org" },
        },
      },
      flagsOff,
      translate,
      year,
    );
    expect(withPhone.contacts).toEqual([
      { kind: "address", text: "1 Sample Road" },
      { kind: "phone", text: "+91 44 0000 0000", href: "tel:+914400000000" },
      { kind: "email", text: "hi@example.org", href: "mailto:hi@example.org" },
    ]);

    const notAPhone = buildFooter(
      { ...SITE_DEFAULTS, footer: { links: [], contact: { phone: "call us" } } },
      flagsOff,
      translate,
      year,
    );
    expect(notAPhone.contacts).toEqual([{ kind: "phone", text: "call us" }]);
  });

  it("opens an address on another site in a new tab with the notice, and keeps the saved words", () => {
    const footer = buildFooter(
      {
        header: { name: "Nest Finder", links: [] },
        footer: {
          about: "A saved sentence.",
          copyright: "Saved copyright line",
          links: [
            { label: "Partner", href: "https://example.org/partner" },
            { label: "Help", href: "/contact" },
          ],
        },
      },
      flagsOff,
      translate,
      year,
    );
    expect(footer.links).toEqual([
      {
        label: "Partner",
        href: "https://example.org/partner",
        external: true,
        newTabLabel: "(opens in a new tab)",
      },
      { label: "Help", href: "/contact" },
    ]);
    expect(footer.about).toBe("A saved sentence.");
    expect(footer.copyright).toBe("Saved copyright line");
    expect(footer.brandName).toBe("Nest Finder");
  });

  it("puts the year in the default copyright line", () => {
    const footer = buildFooter(
      { ...SITE_DEFAULTS, header: { name: "Nest Finder", links: [] } },
      flagsOff,
      translate,
      2027,
    );
    expect(footer.copyright).toBe("© 2027 | All rights reserved.");
  });
});

describe("UT-site-chrome: the contact lines on their own (the contact page's Reach us directly)", () => {
  it("is empty when nothing is set, and holds only the lines that are", () => {
    expect(buildFooterContacts({})).toEqual([]);
    expect(buildFooterContacts({ contact: {} })).toEqual([]);
    expect(buildFooterContacts({ contact: { email: "hi@example.org" } })).toEqual([
      { kind: "email", text: "hi@example.org", href: "mailto:hi@example.org" },
    ]);
  });
});

describe("UT-site-chrome: bottom bar", () => {
  it("has the five items in order, with Post raised, while the AI chat is off", () => {
    const bar = buildBottomBar(translate, flagsOff);
    expect(bar.items.map((item) => item.label)).toEqual(["Home", "Search", "Post", "Saved", "Me"]);
    expect(bar.items.filter((item) => item.raised).map((item) => item.key)).toEqual(["post"]);
    expect(bar.items.some((item) => item.key === "ai" || item.accent)).toBe(false);
  });

  it("has Home, Search, AI, Post and Me with the AI chat on: Post is not raised and Saved is gone (ADD-17)", () => {
    const bar = buildBottomBar(translate, flagsOn);
    expect(bar.items.map((item) => item.label)).toEqual(["Home", "Search", "AI", "Post", "Me"]);
    expect(bar.items.some((item) => item.raised)).toBe(false);
    expect(bar.items.some((item) => item.key === "saved")).toBe(false);
    expect(bar.items[2]).toMatchObject({
      key: "ai",
      href: "/ai-search",
      accent: true,
      ariaLabel: "AI Search",
    });
  });

  it("shows only on the pages the navigation doc lists", () => {
    for (const path of [
      "/",
      "/resale-and-rent",
      "/projects",
      "/compare",
      "/ai-search",
      "/contact",
      "/dashboard",
    ]) {
      expect(isBottomBarVisible(path)).toBe(true);
    }
    for (const path of [
      "/resale-and-rent/two-bhk-ab12cd",
      "/projects/green-acres",
      "/post-property",
      "/post-property/1234",
      "/auth",
      "/builder/login",
      "/admin/dashboard",
      "/privacy",
    ]) {
      expect(isBottomBarVisible(path)).toBe(false);
    }
  });

  it("marks Home, Search and Me as current on their own pages", () => {
    expect(bottomBarCurrentKey("/")).toBe("home");
    expect(bottomBarCurrentKey("/resale-and-rent")).toBe("search");
    expect(bottomBarCurrentKey("/dashboard")).toBe("me");
    expect(bottomBarCurrentKey("/ai-search")).toBe("ai");
    expect(bottomBarCurrentKey("/contact")).toBeUndefined();
  });
});

describe("UT-site-chrome: account menu", () => {
  it("gives a customer the dashboard entries and post a property, and sends sign-out home", () => {
    const menu = buildAccountMenu({ roles: ["customer"], builderId: null }, translate);
    expect(menu.groups.map((group) => group.label)).toEqual(["Dashboard", undefined]);
    expect(menu.groups[0]?.entries.map((entry) => entry.href)).toEqual([
      "/dashboard?tab=saved",
      "/dashboard?tab=listings",
      "/dashboard?tab=received",
      "/dashboard?tab=sent",
    ]);
    expect(menu.roleLabel).toBeUndefined();
    expect(menu.signOutDestination).toBe("/");
  });

  it("adds the builder portal and a role label for an active builder, who signs out to the builder page", () => {
    const menu = buildAccountMenu({ roles: ["customer", "builder"], builderId: "b1" }, translate);
    expect(menu.groups.at(-1)).toEqual({
      label: "Workspaces",
      entries: [{ key: "builderPortal", label: "Builder portal", href: "/builder/dashboard" }],
    });
    expect(menu.roleLabel).toBe("Builder");
    expect(menu.roleTone).toBe("default");
    expect(menu.signOutDestination).toBe("/builder/login");
  });

  it("offers no builder portal to a builder whose record is not active", () => {
    const menu = buildAccountMenu({ roles: ["builder"], builderId: null }, translate);
    expect(menu.groups.map((group) => group.label)).not.toContain("Workspaces");
    expect(menu.roleLabel).toBeUndefined();
    expect(menu.signOutDestination).toBe("/builder/login");
  });

  it("sends an agent to the builder sign-in page and gives no portal entry", () => {
    const menu = buildAccountMenu({ roles: ["agent"], builderId: "b1" }, translate);
    expect(menu.signOutDestination).toBe("/builder/login");
    expect(menu.groups.map((group) => group.label)).not.toContain("Workspaces");
  });

  it("gives an administrator the admin portal, the admin tone and the admin sign-in page", () => {
    const menu = buildAccountMenu(
      { roles: ["customer", "super_admin"], builderId: null },
      translate,
    );
    expect(menu.groups.at(-1)?.entries).toEqual([
      { key: "adminPortal", label: "Admin portal", href: "/admin/dashboard" },
    ]);
    expect(menu.roleLabel).toBe("Admin");
    expect(menu.roleTone).toBe("admin");
    expect(menu.signOutDestination).toBe("/admin/login");
  });

  it("prefers the admin when a person is both admin and builder", () => {
    const menu = buildAccountMenu(
      { roles: ["builder", "super_admin"], builderId: "b1" },
      translate,
    );
    expect(menu.roleLabel).toBe("Admin");
    expect(menu.signOutDestination).toBe("/admin/login");
    expect(menu.groups.at(-1)?.entries.map((entry) => entry.key)).toEqual([
      "builderPortal",
      "adminPortal",
    ]);
  });
});

describe("UT-site-chrome: initials", () => {
  it("takes the first letters of the first and last words", () => {
    expect(initialsFrom("Priya Raman")).toBe("PR");
    expect(initialsFrom("  anitha   devi   kumar ")).toBe("AK");
  });

  it("gives one letter for one word and nothing for no name", () => {
    expect(initialsFrom("Priya")).toBe("P");
    expect(initialsFrom("   ")).toBe("");
    expect(initialsFrom(null)).toBe("");
    expect(initialsFrom(undefined)).toBe("");
  });

  it("works for names that are not written in Latin letters", () => {
    expect(initialsFrom("அன்பு குமார்")).toBe("அக");
  });
});

describe("UT-site-chrome: the header's Sign in link", () => {
  it("asks to come back to the page the visitor is on", () => {
    expect(signInHref("/projects")).toBe("/auth?redirect=%2Fprojects");
    expect(signInHref("/resale-and-rent/two-bhk-ab12cd")).toBe(
      "/auth?redirect=%2Fresale-and-rent%2Ftwo-bhk-ab12cd",
    );
  });

  it("leaves the query out, because it could hold something private", () => {
    expect(signInHref("/resale-and-rent?min=5000000&phone=1")).toBe(
      "/auth?redirect=%2Fresale-and-rent",
    );
  });

  it("sends no return address from home or from a sign-in page", () => {
    for (const path of [
      "/",
      "/auth",
      "/auth/",
      "/builder/login",
      "/admin/login",
      "/reset-password",
    ]) {
      expect(signInHref(path)).toBe("/auth");
    }
  });
});

describe("UT-site-chrome: content module switches (ADR-143)", () => {
  const faqOff = { blog: true, faq: false, careers: true };

  it("recognises a link to a module's page, and only while the module is off", () => {
    expect(isRouteEnabled("/faq", flagsOff, faqOff)).toBe(false);
    expect(isRouteEnabled("/faq?category=buyers#faq-1", flagsOff, faqOff)).toBe(false);
    expect(isRouteEnabled("/faq", flagsOff)).toBe(true);
    expect(isRouteEnabled("/faq", flagsOff, { ...faqOff, faq: true })).toBe(true);
    expect(isRouteEnabled("/faqs-and-more", flagsOff, faqOff)).toBe(true);
    expect(isRouteEnabled("https://example.org/faq", flagsOff, faqOff)).toBe(true);
  });

  it("leaves the FAQ link out of the default header and footer while the FAQ module is off", () => {
    const header = buildHeader(SITE_DEFAULTS.header, flagsOff, translate, faqOff);
    expect(header.links.map((link) => link.label)).not.toContain("FAQ");
    const footer = buildFooter(SITE_DEFAULTS, flagsOff, translate, 2026, faqOff);
    expect(footer.links.map((link) => link.label)).not.toContain("FAQ");
    expect(header.links.map((link) => link.label)).toContain("Contact");
  });

  it("also leaves out a FAQ link the content team saved, so no menu points at a page that is not there", () => {
    const saved = {
      links: [
        { label: "Help", href: "/faq" },
        { label: "Contact", href: "/contact" },
      ],
    };
    expect(buildHeader(saved, flagsOff, translate, faqOff).links.map((link) => link.label)).toEqual(
      ["Contact"],
    );
    expect(buildHeader(saved, flagsOff, translate).links.map((link) => link.label)).toEqual([
      "Help",
      "Contact",
    ]);
    const footer = buildFooter(
      { header: { links: [] }, footer: saved },
      flagsOff,
      translate,
      2026,
      faqOff,
    );
    expect(footer.links.map((link) => link.label)).toEqual(["Contact"]);
  });

  it("shows the FAQ link in the default header and footer while the module is on", () => {
    expect(
      buildHeader(SITE_DEFAULTS.header, flagsOff, translate).links.find(
        (link) => link.href === "/faq",
      )?.label,
    ).toBe("FAQ");
    expect(
      buildFooter(SITE_DEFAULTS, flagsOff, translate, 2026).companyLinks.find(
        (link) => link.href === "/faq",
      )?.label,
    ).toBe("FAQ");
  });
});

describe("UT-site-chrome: the Blog link follows the Blog module's switch (ADR-143)", () => {
  const blogOff = { blog: false, faq: true, careers: true };

  it("recognises a link to the Blog or to an article, and only while the Blog is off", () => {
    expect(isRouteEnabled("/blog", flagsOff, blogOff)).toBe(false);
    expect(isRouteEnabled("/blog/stamp-duty-explained", flagsOff, blogOff)).toBe(false);
    expect(isRouteEnabled("/blog?category=guides&page=2", flagsOff, blogOff)).toBe(false);
    expect(isRouteEnabled("/blog", flagsOff)).toBe(true);
    expect(isRouteEnabled("/blog", flagsOff, { ...blogOff, blog: true })).toBe(true);
    expect(isRouteEnabled("/blogger", flagsOff, blogOff)).toBe(true);
    expect(isRouteEnabled("https://example.org/blog", flagsOff, blogOff)).toBe(true);
    expect(isRouteEnabled("/faq", flagsOff, blogOff)).toBe(true);
  });

  it("shows the Blog link in the default header and footer while the module is on, and drops it while it is off", () => {
    const find = (links: { label: string; href: string }[]) =>
      links.find((link) => link.href === "/blog")?.label;
    expect(find(buildHeader(SITE_DEFAULTS.header, flagsOff, translate).links)).toBe("Blog");
    expect(find(buildFooter(SITE_DEFAULTS, flagsOff, translate, 2026).companyLinks)).toBe("Blog");
    expect(find(buildHeader(SITE_DEFAULTS.header, flagsOff, translate, blogOff).links)).toBe(
      undefined,
    );
    expect(find(buildFooter(SITE_DEFAULTS, flagsOff, translate, 2026, blogOff).companyLinks)).toBe(
      undefined,
    );
  });

  it("also leaves out a Blog link the content team saved", () => {
    const saved = {
      links: [
        { label: "Articles", href: "/blog/stamp-duty" },
        { label: "Contact", href: "/contact" },
      ],
    };
    expect(
      buildHeader(saved, flagsOff, translate, blogOff).links.map((link) => link.label),
    ).toEqual(["Contact"]);
  });
});

import { describe, expect, it, vi, type Mock } from "vitest";
import messages from "@/i18n/messages/en.json";
import type { Logger } from "@/server/logger";
import { SITE_DEFAULTS } from "../defaults";
import type { FeatureFlags } from "../flags";
import { mergeSiteSettings } from "../merge";
import { SEARCH_LINK_PAGES, SITE_SETTING_SCHEMAS } from "../schemas";
import { buildSearchLinks } from "../search-links";

function translate(key: string): string {
  let node: unknown = messages;
  for (const part of key.split(".")) node = (node as Record<string, unknown>)[part];
  if (typeof node !== "string") throw new Error(`missing message ${key}`);
  return node;
}

const flags: FeatureFlags = {
  aiSearch: false,
  mapView: false,
  pgListings: false,
  buyerInterest: false,
  explore3d: false,
  builderAi: false,
};
const log = () => ({ warn: vi.fn() }) as unknown as Logger & { warn: Mock };

const TABS = [
  {
    name: "Flats",
    groups: [
      {
        heading: "By area",
        links: [
          { label: "Adyar", href: "/resale-and-rent" },
          { label: "Partner", href: "https://partner.example/flats" },
        ],
      },
    ],
  },
];
const saved = (value: Partial<(typeof SITE_DEFAULTS)["footer_search_links"]>) => ({
  ...SITE_DEFAULTS.footer_search_links,
  ...value,
});

describe("UT-search-links: what the block shows (ADR-268)", () => {
  it("shows nothing until the admin saves some tabs, and ticks every page from the start", () => {
    expect(SITE_DEFAULTS.footer_search_links).toEqual({ pages: [...SEARCH_LINK_PAGES], tabs: [] });
    for (const page of SEARCH_LINK_PAGES) {
      expect(
        buildSearchLinks(SITE_DEFAULTS.footer_search_links, page, flags, translate),
      ).toBeNull();
    }
  });

  it("lists the eight pages the plan names, and no others", () => {
    expect([...SEARCH_LINK_PAGES]).toEqual([
      "home",
      "project",
      "property",
      "propertyList",
      "projectList",
      "blog",
      "builder",
      "agent",
    ]);
  });

  it("shows the saved tabs on a ticked page, with outside links marked as such", () => {
    const model = buildSearchLinks(saved({ tabs: TABS }), "home", flags, translate);
    expect(model?.tabs.map((tab) => tab.name)).toEqual(["Flats"]);
    expect(model?.tabs[0]?.groups[0]?.links).toEqual([
      { label: "Adyar", href: "/resale-and-rent" },
      {
        label: "Partner",
        href: "https://partner.example/flats",
        external: true,
        newTabLabel: "(opens in a new tab)",
      },
    ]);
  });

  it("never shows on a page that is not ticked, and a saved empty choice shows nowhere", () => {
    const only = saved({ pages: ["blog"], tabs: TABS });
    expect(buildSearchLinks(only, "blog", flags, translate)).not.toBeNull();
    expect(buildSearchLinks(only, "home", flags, translate)).toBeNull();
    const none = saved({ pages: [], tabs: TABS });
    for (const page of SEARCH_LINK_PAGES) {
      expect(buildSearchLinks(none, page, flags, translate)).toBeNull();
    }
  });

  it("leaves out an empty heading, then an empty tab, then the whole block", () => {
    const withEmpty = saved({
      tabs: [
        { name: "Empty tab", groups: [{ heading: "No links", links: [] }] },
        ...TABS.map((tab) => ({
          ...tab,
          groups: [...tab.groups, { heading: "Also empty", links: [] }],
        })),
      ],
    });
    const model = buildSearchLinks(withEmpty, "home", flags, translate);
    expect(model?.tabs.map((tab) => tab.name)).toEqual(["Flats"]);
    expect(model?.tabs[0]?.groups.map((group) => group.heading)).toEqual(["By area"]);
    const onlyEmpty = saved({ tabs: [{ name: "Empty tab", groups: [] }] });
    expect(buildSearchLinks(onlyEmpty, "home", flags, translate)).toBeNull();
  });

  it("leaves out a link to a switched-off page or module, as the footer does", () => {
    const tabs = [
      {
        name: "More",
        groups: [
          {
            heading: "Pages",
            links: [
              { label: "AI search", href: "/ai-search" },
              { label: "Blog", href: "/blog" },
              { label: "Projects", href: "/projects" },
            ],
          },
        ],
      },
    ];
    const model = buildSearchLinks(saved({ tabs }), "home", flags, translate, {
      blog: false,
      faq: true,
      careers: true,
    });
    expect(model?.tabs[0]?.groups[0]?.links.map((link) => link.label)).toEqual(["Projects"]);
  });
});

describe("UT-search-links: the saved shape (ADR-268)", () => {
  it("is read over the default, one key at a time", () => {
    const merged = mergeSiteSettings(
      [{ key: "footer_search_links", value: { tabs: TABS } }],
      log(),
    );
    expect(merged.footer_search_links.tabs).toEqual(TABS);
    expect(merged.footer_search_links.pages).toEqual([...SEARCH_LINK_PAGES]);
  });

  it("holds 4 tabs, 4 headings and 15 links at most, and labels of 60 characters", () => {
    const schema = SITE_SETTING_SCHEMAS.footer_search_links;
    const link = { label: "A", href: "/a" };
    const group = (links: number) => ({
      heading: "H",
      links: Array.from({ length: links }, () => link),
    });
    const tab = (groups: number, links = 1) => ({
      name: "T",
      groups: Array.from({ length: groups }, () => group(links)),
    });
    expect(schema.safeParse({ tabs: Array.from({ length: 4 }, () => tab(4, 15)) }).success).toBe(
      true,
    );
    expect(schema.safeParse({ tabs: Array.from({ length: 5 }, () => tab(1)) }).success).toBe(false);
    expect(schema.safeParse({ tabs: [tab(5)] }).success).toBe(false);
    expect(schema.safeParse({ tabs: [tab(1, 16)] }).success).toBe(false);
    expect(schema.safeParse({ tabs: [{ name: "x".repeat(61), groups: [] }] }).success).toBe(false);
  });

  it("refuses a link that is not a site path or an https address", () => {
    const schema = SITE_SETTING_SCHEMAS.footer_search_links;
    const tabOf = (href: string) => ({
      tabs: [{ name: "T", groups: [{ heading: "H", links: [{ label: "A", href }] }] }],
    });
    expect(schema.safeParse(tabOf("/ok")).success).toBe(true);
    expect(schema.safeParse(tabOf("https://ok.example")).success).toBe(true);
    for (const bad of ["javascript:alert(1)", "//host", "http://plain.example"]) {
      expect(schema.safeParse(tabOf(bad)).success).toBe(false);
    }
  });

  it("ignores a stored row that does not match, and shows the default", () => {
    const merged = mergeSiteSettings(
      [{ key: "footer_search_links", value: { tabs: "nope" } }],
      log(),
    );
    expect(merged.footer_search_links).toEqual(SITE_DEFAULTS.footer_search_links);
  });
});

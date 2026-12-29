import { describe, expect, it } from "vitest";
import { SEARCH_LINK_PAGES } from "@/features/site";
import { saveSearchLinksConfig } from "../action-config";
import { EDITABLE_SETTINGS, SEARCH_LINK_PAGE_KEYS } from "../constants";
import { saveSearchLinksContent, searchLinksValue, type ContentStore } from "../content-service";
import { searchLinksInputSchema } from "../schemas";
import {
  searchLinksFormOf,
  searchLinksPayloadOf,
  searchLinksProblemsOf,
  searchLinksRowsOf,
} from "../search-links-form";

const link = { label: "Adyar", href: "/resale-and-rent" };
const group = { heading: "By area", links: [link] };
const tab = { name: "Flats", groups: [group] };

describe("UT-search-links-input: what a save may hold (ADR-268)", () => {
  it("keeps the admin's page list and the public side's page list equal", () => {
    expect([...SEARCH_LINK_PAGE_KEYS]).toEqual([...SEARCH_LINK_PAGES]);
  });

  it("is its own editable setting, so saving it never writes the footer", () => {
    expect(EDITABLE_SETTINGS).toContain("footer_search_links");
    expect(saveSearchLinksConfig.name).toBe("saveSearchLinks");
  });

  it("accepts 4 tabs of 4 headings of 15 links, and refuses one more of any", () => {
    const links = (count: number) => Array.from({ length: count }, () => link);
    const groups = (count: number, linkCount = 1) =>
      Array.from({ length: count }, () => ({ heading: "H", links: links(linkCount) }));
    const tabs = (count: number, groupCount = 1, linkCount = 1) =>
      Array.from({ length: count }, () => ({ name: "T", groups: groups(groupCount, linkCount) }));
    const ok = (value: unknown) => searchLinksInputSchema.safeParse(value).success;
    expect(ok({ pages: [], tabs: tabs(4, 4, 15) })).toBe(true);
    expect(ok({ pages: [], tabs: tabs(5) })).toBe(false);
    expect(ok({ pages: [], tabs: tabs(1, 5) })).toBe(false);
    expect(ok({ pages: [], tabs: tabs(1, 1, 16) })).toBe(false);
  });

  it("needs a tab name, a heading and a label of at most 60 characters, and a safe address", () => {
    const parse = (value: unknown) => searchLinksInputSchema.safeParse(value);
    expect(parse({ pages: [], tabs: [{ name: " ", groups: [] }] }).success).toBe(false);
    expect(
      parse({ pages: [], tabs: [{ name: "T", groups: [{ heading: "", links: [] }] }] }).success,
    ).toBe(false);
    expect(parse({ pages: [], tabs: [{ name: "x".repeat(61), groups: [] }] }).success).toBe(false);
    const withHref = (href: string) =>
      parse({
        pages: [],
        tabs: [{ name: "T", groups: [{ heading: "H", links: [{ label: "A", href }] }] }],
      });
    expect(withHref("javascript:alert(1)").success).toBe(false);
    expect(withHref("http://plain.example").success).toBe(false);
    expect(withHref("https://ok.example/a").success).toBe(true);
  });

  it("refuses a page that is not one of the eight", () => {
    expect(searchLinksInputSchema.safeParse({ pages: ["faq"], tabs: [] }).success).toBe(false);
  });
});

describe("UT-search-links-save: what is stored (ADR-268)", () => {
  it("stores the pages once each in the admin's order, and the tabs as typed", () => {
    const input = searchLinksInputSchema.parse({
      pages: ["blog", "home", "home"],
      tabs: [tab],
    });
    expect(searchLinksValue(input)).toEqual({ pages: ["home", "blog"], tabs: [tab] });
  });

  it("writes the footer_search_links key only", async () => {
    const written: string[] = [];
    const store: ContentStore = {
      write: (key) => {
        written.push(key);
        return Promise.resolve();
      },
      readBounds: () => Promise.resolve({ south: 0, west: 0, north: 1, east: 1 }),
    };
    const done = await saveSearchLinksContent(
      store,
      searchLinksInputSchema.parse({ pages: [...SEARCH_LINK_PAGES], tabs: [tab] }),
    );
    expect(done.key).toBe("footer_search_links");
    expect(written).toEqual(["footer_search_links"]);
  });

  it("saves a block with no tabs, which shows nothing", () => {
    const input = searchLinksInputSchema.parse({ pages: ["home"], tabs: [] });
    expect(searchLinksValue(input)).toEqual({ pages: ["home"], tabs: [] });
  });
});

describe("UT-search-links-form: the page's values (ADR-268)", () => {
  it("starts with every page ticked and no tabs when nothing is saved", () => {
    const start = searchLinksFormOf({ pages: undefined as never, tabs: [] });
    expect(start.pages).toEqual([...SEARCH_LINK_PAGES]);
    expect(start.tabs).toEqual([]);
  });

  it("starts with what is saved, and sends back the same without the row ids", () => {
    const start = searchLinksFormOf({ pages: ["home", "agent"], tabs: [tab] });
    expect(start.pages).toEqual(["home", "agent"]);
    const rows = searchLinksRowsOf(start);
    expect(rows.tabs[0]?.id).toBe("tab-1");
    expect(rows.tabs[0]?.groups[0]?.links[0]?.id).toBe("tab-1-group-1-link-1");
    expect(searchLinksPayloadOf(rows)).toEqual({ pages: ["home", "agent"], tabs: [tab] });
  });

  it("puts the server's problems on the tab, heading and link row they belong to", () => {
    const rows = searchLinksRowsOf(
      searchLinksFormOf({ pages: ["home"], tabs: [tab, { ...tab, name: "Rent" }] }),
    );
    const found = searchLinksProblemsOf(
      {
        "tabs.1.name": "Enter a name",
        "tabs.0.groups.0.heading": "Enter a heading",
        "tabs.0.groups.0.links.0.href": "Bad address",
      },
      rows.tabs,
    );
    expect(found["tab-2"]).toEqual({ name: "Enter a name" });
    expect(found["tab-1"]).toEqual({
      groups: {
        "tab-1-group-1": {
          heading: "Enter a heading",
          links: { "tab-1-group-1-link-1": { href: "Bad address" } },
        },
      },
    });
  });
});

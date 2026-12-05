// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/i18n/messages/en.json";
import { renderWithMessages } from "../../../../tests/render-intl";
import type { HomeProject } from "../mix";
import type { DeveloperRow, ListingRow } from "../schemas";

const state = vi.hoisted(() => ({
  featured: [] as unknown[],
  newest: [] as unknown[],
  developers: [] as unknown[],
  featuredProjects: [] as HomeProject[],
  newestProjects: [] as HomeProject[],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/saved", () => ({
  SaveHomeButton: () => (
    <button type="button" aria-pressed="false">
      Save to shortlist
    </button>
  ),
}));
vi.mock("@/lib/public-env", () => ({
  publicEnv: { NEXT_PUBLIC_SUPABASE_URL: "https://example-project.supabase.co" },
}));
vi.mock("@/features/site", () => ({
  getSiteSettings: async () => ({
    top_developers: { builderIds: [] },
    project_prime: { min_price: 100_000_000 },
  }),
  getTranslate: async () => (key: string, values?: Record<string, string | number>) => {
    let node: unknown = messages;
    for (const part of key.split(".")) node = (node as Record<string, unknown>)[part];
    if (typeof node !== "string") throw new Error(`missing message ${key}`);
    return node.replace(/\{(\w+)\}/g, (_match, name: string) => String(values?.[name] ?? ""));
  },
}));
vi.mock("../queries", () => ({
  getFeaturedHomes: async () => state.featured,
  getNewestHomes: async () => state.newest,
  getFeaturedProjects: async () => state.featuredProjects,
  getNewestProjects: async () => state.newestProjects,
  getNewLaunchDevelopers: async () => state.developers,
}));

const { FeaturedSection, NewLaunchesSection, NewestSection } = await import("../card-sections");

const home = (short_id: string, title: string): ListingRow => ({
  short_id,
  slug: `home-${short_id}`,
  listing_type: "sale",
  property_type: "apartment",
  title,
  bhk: 3,
  bathrooms: 2,
  area_sqft: 1420,
  price: 12_500_000,
  locality: "Velachery",
  city: "Chennai",
  label: "featured",
  published_at: "2026-11-01T06:00:00Z",
  cover_path: null,
  cover_alt: null,
  ageDays: 3,
});

const developer = (builderId: string, name: string): DeveloperRow => ({
  builderId,
  name,
  description: "Builds homes.",
  projectCount: 3,
  projects: [{ slug: `${builderId}-vista`, name: `${name} Vista`, coverPath: null }],
});

const project = (slug: string, name: string, created: string): HomeProject => ({
  item: {
    slug,
    name,
    developerName: "Kadal Homes",
    status: null,
    offerType: null,
    price: 6_500_000,
    priceType: "basic",
    bhkOptions: [2, 3],
    locality: "Adyar",
    coverPath: null,
    featured: true,
  },
  createdAt: Date.parse(created),
});

beforeEach(() => {
  state.featuredProjects = [];
  state.newestProjects = [];
  state.featured = [];
  state.newest = [];
  state.developers = [];
});

describe("FeaturedSection: Featured homes (S4-T06)", () => {
  it("is not drawn when there are no featured homes, so no gap is left", async () => {
    expect(await FeaturedSection()).toBeNull();
  });

  it("is a region named by its heading, with a card for each home linked by its address", async () => {
    state.featured = [home("aaa11111", "First home"), home("bbb22222", "Second home")];
    renderWithMessages(<>{await FeaturedSection()}</>);
    const region = screen.getByRole("region", { name: "Featured homes" });
    expect(within(region).getByRole("link", { name: "First home" })).toHaveAttribute(
      "href",
      "/resale-and-rent/home-aaa11111-aaa11111",
    );
    expect(within(region).getByRole("link", { name: "Second home" })).toBeInTheDocument();
  });

  it("has a View all link to the homes with the Featured label", async () => {
    state.featured = [home("aaa11111", "First home")];
    renderWithMessages(<>{await FeaturedSection()}</>);
    expect(screen.getByRole("link", { name: "View all" })).toHaveAttribute(
      "href",
      "/resale-and-rent?label=featured",
    );
  });

  it("draws the Save heart and the Compare checkbox on each card (S5-T01, S4-T02)", async () => {
    state.featured = [home("aaa11111", "First home")];
    renderWithMessages(<>{await FeaturedSection()}</>);
    // Save and Compare are the two controls: each a toggle that is not pressed until the visitor chooses it.
    expect(screen.getAllByRole("button")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Save to shortlist" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByRole("button", { name: "Compare" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("mixes a featured project in with the homes, newest first, linked by its slug, with no Save or Compare on it (ADR-232)", async () => {
    state.featured = [home("aaa11111", "First home")];
    state.featuredProjects = [project("kadal-vista", "Kadal Vista", "2026-11-03T00:00:00Z")];
    renderWithMessages(<>{await FeaturedSection()}</>);
    const region = screen.getByRole("region", { name: "Featured homes" });
    expect(within(region).getByRole("link", { name: /Kadal Vista/ })).toHaveAttribute(
      "href",
      "/projects/kadal-vista",
    );
    // the project is newer than the home (3 Nov against 1 Nov), so it comes first
    const links = within(region)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));
    expect(links.indexOf("/projects/kadal-vista")).toBeLessThan(
      links.indexOf("/resale-and-rent/home-aaa11111-aaa11111"),
    );
    // only the home has Save and Compare
    expect(screen.getAllByRole("button")).toHaveLength(2);
  });

  it("shows the projects when no home is featured, and keeps the six places", async () => {
    state.featuredProjects = Array.from({ length: 8 }, (_unused, index) =>
      project(`p${index}`, `Project ${index}`, `2026-11-0${index + 1}T00:00:00Z`),
    );
    renderWithMessages(<>{await FeaturedSection()}</>);
    const region = screen.getByRole("region", { name: "Featured homes" });
    const hrefs = within(region)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href") ?? "")
      .filter((href) => href.startsWith("/projects/"));
    expect(new Set(hrefs).size).toBe(6);
  });
});

describe("NewLaunchesSection: New launches from developers (S4-T06)", () => {
  it("is not drawn when there is no developer to show", async () => {
    expect(await NewLaunchesSection()).toBeNull();
  });

  it("is a region on the darker band, with the line under the title and a card for each developer", async () => {
    state.developers = [developer("b1", "Kadal Homes"), developer("b2", "Nila Habitats")];
    renderWithMessages(<>{await NewLaunchesSection()}</>);
    const region = screen.getByRole("region", { name: "Top developers" });
    expect(region).toHaveAttribute("data-tone", "band");
    expect(within(region).getByText("Approved and published projects only.")).toBeVisible();
    expect(within(region).getByRole("heading", { name: "Kadal Homes" })).toBeVisible();
    expect(within(region).getByRole("heading", { name: "Nila Habitats" })).toBeVisible();
  });

  it("links each project of a developer by its slug, and has a link to all projects", async () => {
    state.developers = [developer("b1", "Kadal Homes")];
    renderWithMessages(<>{await NewLaunchesSection()}</>);
    expect(screen.getByRole("link", { name: "Kadal Homes Vista" })).toHaveAttribute(
      "href",
      "/projects/b1-vista",
    );
    expect(screen.getByRole("link", { name: "See all projects" })).toHaveAttribute(
      "href",
      "/projects",
    );
  });
});

describe("NewestSection: Newest on Find Prop (S4-T06)", () => {
  it("is not drawn when there are no homes", async () => {
    expect(await NewestSection({ brandName: "Find Prop" })).toBeNull();
  });

  it("is a region named by the brand's heading, with the homes in a list that scrolls", async () => {
    state.newest = [home("aaa11111", "First home"), home("bbb22222", "Second home")];
    renderWithMessages(<>{await NewestSection({ brandName: "Find Prop" })}</>);
    const region = screen.getByRole("region", { name: "Newest on Find Prop" });
    const list = within(region).getByRole("list", { name: "Newest homes" });
    expect(within(list).getByRole("link", { name: "First home" })).toBeInTheDocument();
    expect(within(list).getByRole("link", { name: "Second home" })).toBeInTheDocument();
  });

  it("mixes live projects in with the homes, newest first, and keeps the eight places", async () => {
    state.newest = [home("aaa11111", "First home")];
    state.newestProjects = Array.from({ length: 9 }, (_unused, index) =>
      project(`p${index}`, `Project ${index}`, `2026-11-0${index + 1}T00:00:00Z`),
    );
    renderWithMessages(<>{await NewestSection({ brandName: "Find Prop" })}</>);
    const list = screen.getByRole("list", { name: "Newest homes" });
    const hrefs = within(list)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href") ?? "")
      .filter((href) => href.startsWith("/projects/") || href.startsWith("/resale-and-rent/"));
    expect(new Set(hrefs).size).toBe(8);
  });

  it("is drawn from projects alone when there is no home", async () => {
    state.newestProjects = [project("kadal-vista", "Kadal Vista", "2026-11-03T00:00:00Z")];
    renderWithMessages(<>{await NewestSection({ brandName: "Find Prop" })}</>);
    expect(screen.getByRole("link", { name: /Kadal Vista/ })).toBeInTheDocument();
  });

  it("uses the brand name the site content gives", async () => {
    state.newest = [home("aaa11111", "First home")];
    renderWithMessages(<>{await NewestSection({ brandName: "Grove Homes" })}</>);
    expect(screen.getByRole("region", { name: "Newest on Grove Homes" })).toBeInTheDocument();
  });
});

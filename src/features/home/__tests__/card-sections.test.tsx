// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/i18n/messages/en.json";
import { renderWithMessages } from "../../../../tests/render-intl";
import type { HomeProject } from "../mix";
import type { DeveloperRow, ListingRow } from "../schemas";

const state = vi.hoisted(() => ({
  featured: [] as unknown[],
  newest: [] as unknown[],
  developers: [] as unknown[],
  newestProjects: [] as HomeProject[],
  starProjects: [] as HomeProject[],
  starCity: [] as (string | undefined)[],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/saved", () => ({
  SaveHomeButton: () => (
    <button type="button" aria-pressed="false">
      Save to shortlist
    </button>
  ),
  SaveProjectButton: ({ slug }: { slug: string }) => (
    <button type="button" aria-pressed="false" data-project={slug}>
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
  getNewestProjects: async () => state.newestProjects,
  getStarProjects: async (cityKey?: string) => {
    state.starCity.push(cityKey);
    return state.starProjects;
  },
  getNewLaunchDevelopers: async () => state.developers,
}));

const { FeaturedSection, NewLaunchesSection, NewestSection, StarOfMonthSection } =
  await import("../card-sections");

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
  state.newestProjects = [];
  state.featured = [];
  state.newest = [];
  state.developers = [];
  state.starProjects = [];
  state.starCity = [];
});

describe("FeaturedSection: Resale and rent (S4-T06)", () => {
  it("is not drawn when there are no featured homes, so no gap is left", async () => {
    expect(await FeaturedSection()).toBeNull();
  });

  it("is a region named by its heading, with a card for each home linked by its address", async () => {
    state.featured = [home("aaa11111", "First home"), home("bbb22222", "Second home")];
    renderWithMessages(<>{await FeaturedSection()}</>);
    const region = screen.getByRole("region", { name: "Resale and rent" });
    expect(within(region).getByRole("link", { name: "First home" })).toHaveAttribute(
      "href",
      "/resale-and-rent/home-aaa11111-aaa11111",
    );
    expect(within(region).getByRole("link", { name: "Second home" })).toBeInTheDocument();
  });

  it("has a View all link to the homes with the Highlighted label", async () => {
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

  it("never draws a project card, even when featured projects exist (they have their own section)", async () => {
    state.featured = [home("aaa11111", "First home")];
    // the section does not read projects at all: the mocked queries no longer offer a featured-projects reader
    state.newestProjects = [project("kadal-vista", "Kadal Vista", "2026-11-03T00:00:00Z")];
    renderWithMessages(<>{await FeaturedSection()}</>);
    const region = screen.getByRole("region", { name: "Resale and rent" });
    const hrefs = within(region)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href") ?? "");
    expect(hrefs.filter((href) => href.startsWith("/projects/"))).toEqual([]);
    expect(within(region).queryByText(/Kadal Vista/)).not.toBeInTheDocument();
    // the one home keeps its Save and Compare
    expect(screen.getAllByRole("button")).toHaveLength(2);
  });

  it("is not drawn when there are only projects and no featured home", async () => {
    state.newestProjects = [project("kadal-vista", "Kadal Vista", "2026-11-03T00:00:00Z")];
    expect(await FeaturedSection()).toBeNull();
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

  it("draws the Save heart on a project card, but no Compare checkbox", async () => {
    state.newestProjects = [project("kadal-vista", "Kadal Vista", "2026-11-03T00:00:00Z")];
    renderWithMessages(<>{await NewestSection({ brandName: "Find Prop" })}</>);
    const heart = screen.getByRole("button", { name: "Save to shortlist" });
    expect(heart).toHaveAttribute("data-project", "kadal-vista");
    expect(screen.queryByRole("button", { name: "Compare" })).not.toBeInTheDocument();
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

describe("StarOfMonthSection: Star of the month (owner, 8 Dec 2026)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
  });
  afterEach(() => vi.useRealTimers());

  it("is not drawn when there is no featured project, so no gap is left", async () => {
    expect(await StarOfMonthSection()).toBeNull();
  });

  it("is a region titled with the current month in English", async () => {
    vi.setSystemTime(new Date("2026-12-08T06:00:00Z"));
    state.starProjects = [project("kadal-vista", "Kadal Vista", "2026-11-03T00:00:00Z")];
    renderWithMessages(<>{await StarOfMonthSection()}</>);
    const region = screen.getByRole("region", { name: "Star of December" });
    expect(
      within(region).getByRole("list", { name: "Featured projects this month" }),
    ).toBeVisible();
    expect(within(region).getByRole("link", { name: /Kadal Vista/ })).toHaveAttribute(
      "href",
      "/projects/kadal-vista",
    );
  });

  it("names the month by India time, not by the server's UTC day", async () => {
    // 31 Jan 22:00 UTC is already 1 February 03:30 in India.
    vi.setSystemTime(new Date("2027-01-31T22:00:00Z"));
    state.starProjects = [project("kadal-vista", "Kadal Vista", "2026-11-03T00:00:00Z")];
    renderWithMessages(<>{await StarOfMonthSection()}</>);
    expect(screen.getByRole("region", { name: "Star of February" })).toBeVisible();
  });

  it("has a card for each featured project, each with the Save heart and never Compare", async () => {
    state.starProjects = Array.from({ length: 12 }, (_unused, index) =>
      project(`p${index}`, `Project ${index}`, "2026-11-03T00:00:00Z"),
    );
    renderWithMessages(<>{await StarOfMonthSection()}</>);
    const list = screen.getByRole("list", { name: "Featured projects this month" });
    const hrefs = within(list)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href") ?? "")
      .filter((href) => href.startsWith("/projects/"));
    expect(new Set(hrefs).size).toBe(12);
    const hearts = screen.getAllByRole("button", { name: "Save to shortlist" });
    expect(hearts.map((heart) => heart.getAttribute("data-project"))).toEqual(
      Array.from({ length: 12 }, (_unused, index) => `p${index}`),
    );
    expect(screen.queryByRole("button", { name: "Compare" })).not.toBeInTheDocument();
  });

  it("has no description line", async () => {
    state.starProjects = [project("kadal-vista", "Kadal Vista", "2026-11-03T00:00:00Z")];
    renderWithMessages(<>{await StarOfMonthSection()}</>);
    const region = screen.getByRole("region", { name: /Star of/ });
    expect(region.querySelector("h2 + p")).toBeNull();
  });

  it("asks only for the city it is given", async () => {
    await StarOfMonthSection({ cityKey: "madurai" });
    await StarOfMonthSection();
    expect(state.starCity).toEqual(["madurai", undefined]);
  });
});

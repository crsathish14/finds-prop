// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/i18n/messages/en.json";
import { renderWithMessages } from "../../../../tests/render-intl";

const state = vi.hoisted(() => ({
  listings: { homes: [] as unknown[], projects: [] as unknown[] },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/saved", () => ({
  SaveHomeButton: () => (
    <button type="button" aria-pressed="false">
      Save home
    </button>
  ),
  SaveProjectButton: ({ slug }: { slug: string }) => (
    <button type="button" aria-pressed="false" data-project={slug}>
      Save project
    </button>
  ),
}));
vi.mock("@/features/compare", () => ({
  CompareCardToggle: () => (
    <button type="button" aria-pressed="false">
      Compare
    </button>
  ),
}));
vi.mock("@/lib/public-env", () => ({
  publicEnv: { NEXT_PUBLIC_SUPABASE_URL: "https://example-project.supabase.co" },
}));
vi.mock("@/features/site", () => ({
  getSiteSettings: async () => ({ project_prime: { min_price: 100_000_000 } }),
  getTranslate: async () => (key: string) => {
    let node: unknown = messages;
    for (const part of key.split(".")) node = (node as Record<string, unknown>)[part];
    if (typeof node !== "string") throw new Error(`missing message ${key}`);
    return node;
  },
}));
vi.mock("../queries", () => ({ getBuilderListings: async () => state.listings }));

const { BuilderListings } = await import("../builder-listings");

const project = (slug: string, name: string) => ({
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
  featured: false,
});

beforeEach(() => {
  state.listings = { homes: [], projects: [] };
});

describe("BuilderListings", () => {
  it("is not drawn when the builder has no home and no project", async () => {
    expect(await BuilderListings({ builderId: "b1" })).toBeNull();
  });

  it("draws the Save heart on each project card, and no Compare checkbox", async () => {
    state.listings = {
      homes: [],
      projects: [project("kadal-vista", "Kadal Vista"), project("nila-park", "Nila Park")],
    };
    renderWithMessages(<>{await BuilderListings({ builderId: "b1" })}</>);
    const region = screen.getByRole("region", { name: messages.builderPage.projects });
    const hearts = within(region).getAllByRole("button", { name: "Save project" });
    expect(hearts.map((heart) => heart.getAttribute("data-project"))).toEqual([
      "kadal-vista",
      "nila-park",
    ]);
    expect(within(region).queryByRole("button", { name: "Compare" })).not.toBeInTheDocument();
  });
});

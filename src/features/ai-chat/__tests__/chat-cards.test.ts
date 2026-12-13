import { describe, expect, it, vi } from "vitest";
import { projectData, propertyData } from "../tools/__tests__/fixtures";

const reads = vi.hoisted(() => ({ property: vi.fn(), project: vi.fn(), compared: vi.fn() }));

vi.mock("@/features/property", () => ({ getProperty: reads.property }));
vi.mock("@/features/projects", async () => ({
  getProject: reads.project,
  toProjectCard: (await import("../../projects/cards")).toProjectCard,
}));
vi.mock("@/features/compare", async () => ({
  getComparedHomes: reads.compared,
  compareHref: (await import("../../compare/store")).compareHref,
  COMPARE_MIN: 2,
}));
vi.mock("@/features/saved", async () => ({
  toSavedCard: (await import("../../saved/cards")).toSavedCard,
}));
vi.mock("@/features/home", () => ({
  LISTING_BUCKET: "listing-photos",
  publicStorageUrl: (base: string, bucket: string, path: string) => `${base}/${bucket}/${path}`,
}));
// A Server Action cannot use the page's translator: it reads the locale through next/root-params, which throws there.
vi.mock("@/features/site", () => ({
  getTranslate: async () => {
    throw new Error("import('next/root-params').locale() was used inside a Server Action");
  },
}));
vi.mock("next/root-params", () => ({
  locale: async () => {
    throw new Error("locale() was used inside a Server Action");
  },
}));

const { readChatCards, readContextStrip } = await import("../chat-cards");
const { readChatCardsInputSchema } = await import("../schemas");

describe("the cards under an answer (AI-P5-T02)", () => {
  it("builds a home card and a project card from the public reads, in the order asked", async () => {
    reads.property.mockResolvedValue({
      status: "found",
      property: propertyData({ shortId: "k3x9a2bd", slug: "two-bhk", title: "Two bedroom flat" }),
      readAt: "2026-11-14T00:00:00.000Z",
    });
    reads.project.mockResolvedValue({
      status: "found",
      project: projectData({ slug: "kadal-vista", name: "Kadal Vista" }),
      readAt: "2026-11-14T00:00:00.000Z",
    });
    const cards = await readChatCards([
      { kind: "project", slug: "kadal-vista" },
      { kind: "home", homeId: "k3x9a2bd", slug: "ignored-by-the-read" },
    ]);
    expect(cards.map((card) => card.kind)).toEqual(["project", "home"]);
    const [project, home] = cards;
    expect(project?.kind === "project" && project.card.href).toBe("/projects/kadal-vista");
    expect(project?.kind === "project" && project.card.name).toBe("Kadal Vista");
    // The link comes from the id and slug the database returned, never from the reference.
    expect(home?.kind === "home" && home.card.href).toBe("/resale-and-rent/two-bhk-k3x9a2bd");
    expect(home?.kind === "home" && home.shortId).toBe("k3x9a2bd");
  });

  it("builds a card without anything that needs a route context (it runs in a Server Action)", async () => {
    reads.property.mockResolvedValue({
      status: "found",
      property: propertyData({ shortId: "k3x9a2bd", slug: "two-bhk", title: "Two bedroom flat" }),
      readAt: "2026-11-14T00:00:00.000Z",
    });
    const cards = await readChatCards([{ kind: "home", homeId: "k3x9a2bd", slug: "x" }]);
    expect(cards).toHaveLength(1);
  });

  it("shows Highlighted on a featured home, Featured on a promoted project, and not on any other (ADR-215, changing ADR-206)", async () => {
    reads.property.mockResolvedValue({
      status: "found",
      property: propertyData({ shortId: "k3x9a2bd", slug: "two-bhk", label: "featured" }),
      readAt: "2026-11-14T00:00:00.000Z",
    });
    reads.project.mockResolvedValue({
      status: "found",
      project: projectData({ slug: "kadal-vista", featured: true }),
      readAt: "2026-11-14T00:00:00.000Z",
    });
    const [home, project] = await readChatCards([
      { kind: "home", homeId: "k3x9a2bd", slug: "two-bhk" },
      { kind: "project", slug: "kadal-vista" },
    ]);
    expect(home?.kind === "home" && home.card.label).toBe("featured");
    expect(project?.kind === "project" && project.card.featured).toBe(true);
    reads.project.mockResolvedValue({
      status: "found",
      project: projectData({ slug: "plain-project", featured: false }),
      readAt: "2026-11-14T00:00:00.000Z",
    });
    const [plain] = await readChatCards([{ kind: "project", slug: "plain-project" }]);
    expect(plain?.kind === "project" && plain.card.featured).toBe(false);
  });

  it("keeps a home's Prime or budget label", async () => {
    reads.property.mockResolvedValue({
      status: "found",
      property: propertyData({ shortId: "k3x9a2bd", slug: "two-bhk", label: "prime" }),
      readAt: "2026-11-14T00:00:00.000Z",
    });
    const [home] = await readChatCards([{ kind: "home", homeId: "k3x9a2bd", slug: "two-bhk" }]);
    expect(home?.kind === "home" && home.card.label).toBe("prime");
  });

  it("leaves out a home or a project that is not there any more", async () => {
    reads.property.mockResolvedValue({ status: "missing", readAt: "2026-11-14T00:00:00.000Z" });
    reads.project.mockResolvedValue({ status: "missing", readAt: "2026-11-14T00:00:00.000Z" });
    expect(
      await readChatCards([
        { kind: "home", homeId: "k3x9a2bd", slug: "gone" },
        { kind: "project", slug: "gone-project" },
      ]),
    ).toEqual([]);
  });
});

describe("the card request (AI-P5-T02)", () => {
  const home = { kind: "home", homeId: "k3x9a2bd", slug: "two-bhk" };
  const project = { kind: "project", slug: "kadal-vista" };

  it("accepts up to six references", () => {
    expect(
      readChatCardsInputSchema.safeParse({
        references: [home, project, home, project, home, project],
      }).success,
    ).toBe(true);
    expect(readChatCardsInputSchema.safeParse({ references: [] }).success).toBe(true);
  });

  it("refuses more than six, a bad id, a bad slug and any other kind", () => {
    const refused = (references: unknown) =>
      readChatCardsInputSchema.safeParse({ references }).success === false;
    expect(refused(Array.from({ length: 7 }, () => home))).toBe(true);
    expect(refused([{ ...home, homeId: "not-an-id" }])).toBe(true);
    expect(refused([{ kind: "project", slug: "Has Spaces" }])).toBe(true);
    expect(refused([{ kind: "builder", slug: "kadal-homes" }])).toBe(true);
  });
});

describe("the 'Asking about' strip's facts (ASK_ABOUT plan, PR 2)", () => {
  const READ_AT = "2026-12-12T00:00:00.000Z";

  it("gives a home's strip only the facts the public card shows, with the card's own link", async () => {
    reads.property.mockResolvedValue({
      status: "found",
      property: propertyData({ shortId: "k3x9a2bd", slug: "two-bhk", title: "Two bedroom flat" }),
      readAt: READ_AT,
    });
    const item = await readContextStrip({ home: "k3x9a2bd" });
    expect(item?.kind).toBe("home");
    if (item?.kind !== "home") return;
    expect(item.home.href).toBe("/resale-and-rent/two-bhk-k3x9a2bd");
    expect(item.home.title).toBe("Two bedroom flat");
    expect(Object.keys(item.home).sort()).toEqual(
      expect.arrayContaining(["city", "href", "listingType", "locality", "rupees", "title"]),
    );
    expect(
      Object.keys(item.home).every((key) =>
        ["city", "cover", "href", "listingType", "locality", "rupees", "title"].includes(key),
      ),
    ).toBe(true);
  });

  it("gives a project's strip its name and link", async () => {
    reads.project.mockResolvedValue({
      status: "found",
      project: projectData({ slug: "kadal-vista", name: "Kadal Vista" }),
      readAt: READ_AT,
    });
    const item = await readContextStrip({ project: "kadal-vista" });
    expect(item?.kind === "project" && item.project.href).toBe("/projects/kadal-vista");
    expect(item?.kind === "project" && item.project.name).toBe("Kadal Vista");
  });

  it("gives the compared homes' strip their titles and the comparison's link", async () => {
    reads.compared.mockResolvedValue({
      properties: [
        propertyData({ shortId: "k3x9a2bd", title: "Two bedroom flat" }),
        propertyData({ shortId: "m4y8b3ce", title: "Three bedroom villa" }),
      ],
      readAt: READ_AT,
    });
    const item = await readContextStrip({ compare: ["k3x9a2bd", "m4y8b3ce"] });
    expect(item?.kind === "compare" && item.compare.href).toBe("/compare?ids=k3x9a2bd,m4y8b3ce");
    expect(item?.kind === "compare" && item.compare.homes.map((home) => home.title)).toEqual([
      "Two bedroom flat",
      "Three bedroom villa",
    ]);
  });

  it("gives no strip for no context, or for a home, project or comparison that is not listed any more", async () => {
    expect(await readContextStrip(null)).toBeNull();
    reads.property.mockResolvedValue({ status: "missing", readAt: READ_AT });
    expect(await readContextStrip({ home: "k3x9a2bd" })).toBeNull();
    reads.project.mockResolvedValue({ status: "missing", readAt: READ_AT });
    expect(await readContextStrip({ project: "kadal-vista" })).toBeNull();
    reads.compared.mockResolvedValue({
      properties: [propertyData({ shortId: "k3x9a2bd" })],
      readAt: READ_AT,
    });
    expect(await readContextStrip({ compare: ["k3x9a2bd", "m4y8b3ce"] })).toBeNull();
    // Only what the last answer showed is not a subject of the strip.
    expect(await readContextStrip({ shownHomes: ["k3x9a2bd"] })).toBeNull();
  });
});

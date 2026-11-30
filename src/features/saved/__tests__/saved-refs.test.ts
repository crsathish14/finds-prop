import { beforeEach, describe, expect, it, vi } from "vitest";

type Answer = { data: unknown[] | null; error: null | { code: string } };

const db = vi.hoisted(() => ({
  answers: {} as Record<string, Answer>,
  logged: [] as unknown[][],
  property: vi.fn(),
  project: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/property", () => ({ getProperty: db.property }));
vi.mock("@/features/projects", () => ({ getProject: db.project }));
vi.mock("@/server/logger", () => ({
  logger: { error: (...args: unknown[]) => db.logged.push(args) },
}));
vi.mock("@/server/supabase/server", () => ({
  createServerSupabase: async () => ({
    from: (table: string) => ({
      select: () => ({
        order: () => ({ limit: async () => db.answers[table] ?? { data: [], error: null } }),
      }),
    }),
  }),
}));

const { savedKeys, savedListings, savedRefs, SAVED_LIMIT } = await import("../queries");

const home = (shortId: string, at: string) => ({
  created_at: at,
  properties: { short_id: shortId },
});
const project = (slug: string, at: string) => ({ created_at: at, projects: { slug } });

beforeEach(() => {
  db.answers = {};
  db.logged = [];
  db.property.mockReset();
  db.project.mockReset();
});

describe("savedRefs: saved homes and projects in one list, newest saved first (ADR-227)", () => {
  it("merges the two lists by the time each was saved", async () => {
    db.answers = {
      saved_properties: {
        data: [
          home("aaaaaaaa", "2026-11-30T10:00:00+00:00"),
          home("bbbbbbbb", "2026-11-28T10:00:00+00:00"),
        ],
        error: null,
      },
      saved_projects: {
        data: [project("kadal-vista", "2026-11-29T10:00:00+00:00")],
        error: null,
      },
    };
    expect((await savedRefs()).map((ref) => `${ref.kind}:${ref.key}`)).toEqual([
      "home:aaaaaaaa",
      "project:kadal-vista",
      "home:bbbbbbbb",
    ]);
    expect(await savedKeys()).toEqual({
      shortIds: ["aaaaaaaa", "bbbbbbbb"],
      projectSlugs: ["kadal-vista"],
    });
  });

  it("keeps at most the limit in all, the newest", async () => {
    const day = (date: number) => `2026-11-${String(date).padStart(2, "0")}T00:00:00+00:00`;
    db.answers = {
      saved_properties: {
        data: Array.from({ length: SAVED_LIMIT }, (_, index) =>
          home(`home${String(index).padStart(4, "0")}`, day(1)),
        ),
        error: null,
      },
      saved_projects: { data: [project("kadal-vista", day(2))], error: null },
    };
    const refs = await savedRefs();
    expect(refs).toHaveLength(SAVED_LIMIT);
    expect(refs[0]).toMatchObject({ kind: "project", key: "kadal-vista" });
  });

  it("throws and logs when the projects read fails", async () => {
    db.answers = { saved_projects: { data: null, error: { code: "XX000" } } };
    await expect(savedRefs()).rejects.toEqual({ code: "XX000" });
    expect(db.logged).toEqual([["saved projects could not be read", { errorCode: "XX000" }]]);
  });

  it("draws each item from the public read, leaving out one that is no longer found", async () => {
    db.answers = {
      saved_properties: { data: [home("aaaaaaaa", "2026-11-30T10:00:00+00:00")], error: null },
      saved_projects: {
        data: [
          project("kadal-vista", "2026-11-29T10:00:00+00:00"),
          project("gone-away", "2026-11-28T10:00:00+00:00"),
        ],
        error: null,
      },
    };
    db.property.mockResolvedValue({ status: "found", property: { shortId: "aaaaaaaa" } });
    db.project.mockImplementation(async (slug: string) =>
      slug === "kadal-vista"
        ? { status: "found", project: { slug: "kadal-vista" } }
        : { status: "missing" },
    );
    expect(await savedListings()).toEqual([
      { kind: "home", id: "home:aaaaaaaa", home: { shortId: "aaaaaaaa" } },
      { kind: "project", id: "project:kadal-vista", project: { slug: "kadal-vista" } },
    ]);
  });
});

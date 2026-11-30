import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  answers: {} as Record<string, { count: number | null; error: null | { code: string } }>,
  asked: [] as string[],
  logged: [] as unknown[][],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/property", () => ({ getProperty: vi.fn() }));
vi.mock("@/features/projects", () => ({ getProject: vi.fn() }));
vi.mock("@/server/logger", () => ({
  logger: { error: (...args: unknown[]) => db.logged.push(args) },
}));
vi.mock("@/server/supabase/server", () => ({
  createServerSupabase: async () => ({
    from: (table: string) => ({
      select: async (columns: string, options: unknown) => {
        db.asked.push(`${table}:${columns}:${JSON.stringify(options)}`);
        return db.answers[table] ?? { count: 0, error: null };
      },
    }),
  }),
}));

const { countSavedHomes } = await import("../queries");

beforeEach(() => {
  db.answers = {};
  db.asked = [];
  db.logged = [];
});

describe("countSavedHomes: the number on the Saved tab (S6-T03, ADR-227)", () => {
  it("counts homes and projects through the same inner joins as the list", async () => {
    db.answers = {
      saved_properties: { count: 3, error: null },
      saved_projects: { count: 2, error: null },
    };
    expect(await countSavedHomes()).toBe(5);
    expect(db.asked).toEqual([
      'saved_properties:properties!inner(short_id):{"count":"exact","head":true}',
      'saved_projects:projects!inner(slug):{"count":"exact","head":true}',
    ]);
  });

  it("is 0 when the database gives no count", async () => {
    db.answers = {
      saved_properties: { count: null, error: null },
      saved_projects: { count: null, error: null },
    };
    expect(await countSavedHomes()).toBe(0);
  });

  it("logs the code and throws when the homes read fails", async () => {
    db.answers = { saved_properties: { count: null, error: { code: "XX000" } } };
    await expect(countSavedHomes()).rejects.toEqual({ code: "XX000" });
    expect(db.logged).toEqual([["saved homes could not be counted", { errorCode: "XX000" }]]);
  });

  it("logs the code and throws when the projects read fails", async () => {
    db.answers = { saved_projects: { count: null, error: { code: "XX001" } } };
    await expect(countSavedHomes()).rejects.toEqual({ code: "XX001" });
    expect(db.logged).toEqual([["saved projects could not be counted", { errorCode: "XX001" }]]);
  });
});

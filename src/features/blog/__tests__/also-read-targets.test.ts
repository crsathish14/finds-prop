import { beforeEach, describe, expect, it, vi } from "vitest";
import { CACHE_TAGS, tagsAfterBlogChange } from "@/lib/cache-tags";

// UT-blog-also-read-targets (ADR-266): the read behind an "Also read" block. It asks the database only for published
// articles, by id, with the cookie-less client, so the row policy decides what exists: a draft's, an archived article's
// or a trashed one's title and address never come back. It is cached under the Blog's tag, which every publish,
// unpublish, rename and move to Trash refreshes, so the link follows the other article's current title.

const cacheTag = vi.fn();
const cacheLife = vi.fn();
const eq = vi.fn();
const inIds = vi.fn();
const select = vi.fn();
const error = vi.fn();

vi.mock("next/cache", () => ({ cacheTag, cacheLife }));
vi.mock("@/server/logger", () => ({ logger: { error, warn: vi.fn(), info: vi.fn() } }));
vi.mock("@/server/supabase/public", () => ({
  createPublicSupabase: () => ({ from: () => ({ select }) }),
}));
vi.mock("@/server/supabase/server", () => ({ createServerSupabase: vi.fn() }));
vi.mock("@/features/content-categories", () => ({ getPublicCategories: async () => [] }));

const { getAlsoReadTargets } = await import("../queries");

const ONE = "a1000000-0000-4000-8000-000000000001";
const TWO = "a2000000-0000-4000-8000-000000000002";

beforeEach(() => {
  vi.clearAllMocks();
  select.mockReturnValue({ in: inIds });
  inIds.mockReturnValue({ eq });
  eq.mockResolvedValue({
    data: [{ id: ONE, slug: "registration-charges", title: "Registration charges explained" }],
    error: null,
  });
});

describe("UT-blog-also-read-targets: getAlsoReadTargets", () => {
  it("asks for the title and address of published articles only, by id", async () => {
    const targets = await getAlsoReadTargets([TWO, ONE, ONE]);
    expect(select).toHaveBeenCalledWith("id, slug, title");
    expect(inIds).toHaveBeenCalledWith("id", [ONE, TWO]);
    expect(eq).toHaveBeenCalledWith("status", "published");
    // An id the database did not answer (a draft, archived, trashed or gone article) has no entry.
    expect(targets).toEqual({
      [ONE]: { title: "Registration charges explained", slug: "registration-charges" },
    });
    expect(targets[TWO]).toBeUndefined();
  });

  it("is cached under the Blog's tag, which every blog change refreshes", async () => {
    await getAlsoReadTargets([ONE]);
    expect(cacheTag).toHaveBeenCalledWith(CACHE_TAGS.blog);
    expect(tagsAfterBlogChange("any-slug")).toContain(CACHE_TAGS.blog);
  });

  it("asks nothing for no ids or for ids that are not UUIDs", async () => {
    expect(await getAlsoReadTargets([])).toEqual({});
    expect(await getAlsoReadTargets(["", "not-an-id"])).toEqual({});
    expect(select).not.toHaveBeenCalled();
  });

  it("answers no links, and logs the code only, when the database fails", async () => {
    eq.mockResolvedValue({ data: null, error: { code: "XX000", message: "secret text" } });
    expect(await getAlsoReadTargets([ONE])).toEqual({});
    expect(error).toHaveBeenCalledWith("the blog's also-read links could not be read", {
      errorCode: "XX000",
    });
  });
});

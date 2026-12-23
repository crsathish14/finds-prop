import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PROPERTY_TYPES } from "@/config/search-options";
import { updateBlogPostSchema } from "../schemas";
import { toAdminPostView, toArticleView, type AdminPostRow } from "../view";

/** ADR-263: an article may name a city and a kind of property; the values are the search page's. */
const POST = "00000000-0000-4000-b500-0000000000a1";

const input = {
  postId: POST,
  title: "Guide to buying",
  slug: "guide",
  excerpt: "A guide.",
  body: [{ type: "paragraph", text: "Hi" }],
  categoryId: null,
  tags: [],
  authorName: "Asha Rao",
  seoTitle: null,
  seoDescription: null,
};

describe("UT-blog-city-type-schema: the editor's two optional values", () => {
  it("keeps a city key and a kind of property", () => {
    const parsed = updateBlogPostSchema.parse({
      ...input,
      cityKey: "chennai",
      propertyType: "apartment",
    });
    expect(parsed).toMatchObject({ cityKey: "chennai", propertyType: "apartment" });
  });

  it("reads empty or missing as none", () => {
    expect(updateBlogPostSchema.parse({ ...input, cityKey: "", propertyType: "" })).toMatchObject({
      cityKey: null,
      propertyType: null,
    });
    expect(updateBlogPostSchema.parse(input)).toMatchObject({ cityKey: null, propertyType: null });
  });

  it("accepts every kind the search page accepts and nothing else", () => {
    for (const type of PROPERTY_TYPES) {
      expect(updateBlogPostSchema.safeParse({ ...input, propertyType: type }).success).toBe(true);
    }
    for (const bad of ["flat", "Apartment", "land"]) {
      expect(updateBlogPostSchema.safeParse({ ...input, propertyType: bad }).success).toBe(false);
    }
  });

  it("refuses a city that is not a city key", () => {
    for (const bad of ["Chennai", "chen nai", "a", "chennai!", "x".repeat(81)]) {
      expect(updateBlogPostSchema.safeParse({ ...input, cityKey: bad }).success).toBe(false);
    }
  });
});

describe("UT-blog-city-type-migration: the table checks the search page's kinds", () => {
  const sql = readFileSync(
    join(process.cwd(), "supabase/migrations/20261223100000_blog_city_type.sql"),
    "utf8",
  );
  it("lists exactly PROPERTY_TYPES", () => {
    const quoted = PROPERTY_TYPES.map((type) => `'${type}'`).join(", ");
    expect(sql).toContain(`check (property_type in (${quoted}))`);
  });
  it("points the city at the cities table", () => {
    expect(sql).toContain("references public.cities (key)");
  });
});

describe("UT-blog-city-type-view: both values reach the article and the editor", () => {
  const row: AdminPostRow = {
    id: POST,
    slug: "guide",
    title: "Guide",
    excerpt: "A guide.",
    body: [{ type: "paragraph", text: "Hi" }],
    cover_path: null,
    cover_alt: null,
    category_id: null,
    tags: [],
    author_name: "Asha Rao",
    status: "published",
    published_at: "2026-03-01T10:00:00+00:00",
    seo_title: null,
    seo_description: null,
    read_minutes: 1,
    updated_at: "2026-03-02T10:00:00+00:00",
    created_at: "2026-02-01T10:00:00+00:00",
    deleted_at: null,
    city_key: "chennai",
    property_type: "villa",
  };
  const imageUrl = (path: string) => `https://files.test/${path}`;

  it("the public article view model carries them", () => {
    expect(toArticleView(row, null, imageUrl)).toMatchObject({
      cityKey: "chennai",
      propertyType: "villa",
    });
    expect(
      toArticleView({ ...row, city_key: null, property_type: null }, null, imageUrl),
    ).toMatchObject({
      cityKey: null,
      propertyType: null,
    });
  });

  it("the editor's view carries them", () => {
    expect(toAdminPostView(row, imageUrl)).toMatchObject({
      cityKey: "chennai",
      propertyType: "villa",
    });
  });
});

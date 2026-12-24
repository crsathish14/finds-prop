import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { blocksToPlainText, excerptFromBlocks, readMinutesOf } from "../body-text";
import { KEY_POINT_MAX, KEY_POINTS_MAX, KEY_POINTS_MIN } from "../constants";
import { blockSchema, bodySchema, storedBodySchema, type Block } from "../schemas";

const ARTICLE = "00000000-0000-4000-b600-0000000000a1";
const points = (...items: string[]) => ({ type: "key_points", items });
const alsoRead = (postId: string) => ({ type: "also_read", post_id: postId });

describe("UT-blog-key-points-schema: the Key points block (ADR-266)", () => {
  it("accepts 3 to 5 lines and keeps them as typed", () => {
    const block = points("One", "Two", "Three");
    expect(blockSchema.parse(block)).toEqual(block);
    expect(blockSchema.safeParse(points("1", "2", "3", "4", "5")).success).toBe(true);
    expect(bodySchema.safeParse([block]).success).toBe(true);
  });

  it("refuses fewer than 3 and more than 5 lines", () => {
    expect(KEY_POINTS_MIN).toBe(3);
    expect(KEY_POINTS_MAX).toBe(5);
    expect(blockSchema.safeParse(points("One", "Two")).success).toBe(false);
    expect(blockSchema.safeParse(points("1", "2", "3", "4", "5", "6")).success).toBe(false);
    expect(blockSchema.safeParse(points()).success).toBe(false);
  });

  it("holds a line to 1 to 200 characters on one line", () => {
    expect(blockSchema.safeParse(points("a", "b", "x".repeat(KEY_POINT_MAX))).success).toBe(true);
    expect(blockSchema.safeParse(points("a", "b", "x".repeat(KEY_POINT_MAX + 1))).success).toBe(
      false,
    );
    expect(blockSchema.safeParse(points("a", "", "c")).success).toBe(false);
    expect(blockSchema.safeParse(points("a", "   ", "c")).success).toBe(false);
    expect(blockSchema.safeParse(points("a", "two\nlines", "c")).success).toBe(false);
  });

  it("refuses an unknown key and keeps links under ADR-169's rules", () => {
    expect(blockSchema.safeParse({ ...points("a", "b", "c"), title: "x" }).success).toBe(false);
    expect(
      blockSchema.safeParse(points("See [RERA](https://rera.example.gov.in/x)", "[us](/blog)", "c"))
        .success,
    ).toBe(true);
    expect(blockSchema.safeParse(points("[x](http://example.com)", "b", "c")).success).toBe(false);
    expect(blockSchema.safeParse(points("see [note](below)", "b", "c")).success).toBe(false);
  });
});

describe("UT-blog-also-read-schema: the Also read block (ADR-266)", () => {
  it("holds only the id of another article", () => {
    expect(blockSchema.parse(alsoRead(ARTICLE))).toEqual(alsoRead(ARTICLE));
    expect(blockSchema.safeParse({ type: "also_read" }).success).toBe(false);
    expect(blockSchema.safeParse(alsoRead("not-an-id")).success).toBe(false);
    expect(blockSchema.safeParse(alsoRead("")).success).toBe(false);
  });

  it("refuses a copied title or address: nothing but the id is stored", () => {
    expect(blockSchema.safeParse({ ...alsoRead(ARTICLE), title: "Copied" }).success).toBe(false);
    expect(blockSchema.safeParse({ ...alsoRead(ARTICLE), slug: "copied" }).success).toBe(false);
  });

  it("stores the id in lower case", () => {
    expect(blockSchema.parse(alsoRead(ARTICLE.toUpperCase()))).toEqual(alsoRead(ARTICLE));
  });

  it("reads back from storage like any other block", () => {
    const stored = storedBodySchema.safeParse([points("a", "b", "c"), alsoRead(ARTICLE)]);
    expect(stored.success).toBe(true);
  });
});

describe("UT-blog-key-points-text: the plain text (the same vectors as supabase/tests/blog_key_points.test.sql)", () => {
  it("reads Key points like list items, a link as its label", () => {
    expect(
      blocksToPlainText([
        points("First point", "See [the guide](https://example.com/g)", "Third") as Block,
      ]),
    ).toBe("First point See the guide Third");
  });

  it("adds no words for an Also read block, so another article's title never enters this text", () => {
    expect(
      blocksToPlainText([
        { type: "paragraph", text: "Before" },
        alsoRead(ARTICLE) as Block,
        { type: "paragraph", text: "After" },
      ]),
    ).toBe("Before After");
  });

  it("counts the Key points words in the reading time and the excerpt", () => {
    const blocks = [points("a b c d", "e f", "g") as Block];
    expect(readMinutesOf(blocks)).toBe(1);
    expect(excerptFromBlocks([{ type: "paragraph", text: "Hello there." }, ...blocks])).toContain(
      "Hello there.",
    );
  });
});

describe("UT-blog-key-points-migration: the database function names the same limits", () => {
  const sql = readFileSync(
    join(process.cwd(), "supabase/migrations/20261223170000_blog_key_points.sql"),
    "utf8",
  );

  it("knows the two kinds and holds Key points to the same limits as the form", () => {
    expect(sql).toContain("when 'key_points' then");
    expect(sql).toContain("when 'also_read' then");
    expect(sql).toContain(
      `jsonb_array_length(block -> 'items') between ${KEY_POINTS_MIN} and ${KEY_POINTS_MAX}`,
    );
    expect(sql).toContain(
      `char_length(btrim(point.entry #>> '{}')) between 1 and ${KEY_POINT_MAX}`,
    );
  });

  it("does not replace blog_body_text (it already reads items and no part of an id)", () => {
    expect(sql).not.toContain("function public.blog_body_text");
  });
});

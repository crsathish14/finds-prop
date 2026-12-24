import { describe, expect, it } from "vitest";
import { bodySchema } from "../../schemas";
import {
  BLOCKS_MAX,
  BLOG_ALT_MAX,
  HEADING_MAX,
  LIST_ITEMS_MAX,
  LIST_ITEM_MAX,
  PARAGRAPH_MAX,
  TABLE_CELL_MAX,
  TABLE_COLUMNS_MAX,
  TABLE_HEADER_CELL_MAX,
  TABLE_ROWS_MAX,
  KEY_POINTS_MAX,
  KEY_POINTS_MIN,
  KEY_POINT_MAX,
} from "../../constants";
import { AI_PROMPT_EXAMPLE, buildAiPrompt } from "../ai-prompt";
import { convertMarkdown } from "../convert";

describe("buildAiPrompt: the prompt for any AI tool (ADR-173)", () => {
  const prompt = buildAiPrompt();

  it("states the limits the converter and the database hold", () => {
    expect(prompt).toContain(`at most ${HEADING_MAX} characters`);
    expect(prompt).toContain(`${PARAGRAPH_MAX.toLocaleString("en-US")} characters`);
    expect(prompt).toContain(`${LIST_ITEM_MAX} characters`);
    expect(prompt).toContain(`${LIST_ITEMS_MAX} items`);
    expect(prompt).toContain(`${BLOCKS_MAX} blocks`);
    expect(prompt).toContain(`${BLOG_ALT_MAX} characters`);
    expect(prompt).toContain(
      `at most ${TABLE_COLUMNS_MAX} columns and at most ${TABLE_ROWS_MAX} rows`,
    );
    expect(prompt).toContain(
      `at most ${TABLE_HEADER_CELL_MAX} characters and any other cell at most ${TABLE_CELL_MAX}`,
    );
  });

  it("teaches the two boxes, with their limits, and only when the original has them (ADR-266)", () => {
    expect(prompt).toContain(":::key-points");
    expect(prompt).toContain(":::also-read /blog/");
    expect(prompt).toContain(
      `at least ${KEY_POINTS_MIN} and at most ${KEY_POINTS_MAX} points, and each point is at most ${KEY_POINT_MAX} characters`,
    );
    expect(prompt).toContain("use these only when the original article really has them");
    expect(prompt).toContain("Do NOT make a Key points box from the article's own text");
    expect(prompt).toContain("Never invent an address");
    // The rule of ADR-173 stays: the author's words, nothing added.
    expect(prompt).toContain(
      "Keep the author's words. Do not rewrite, shorten, summarise or add anything.",
    );
  });

  it("describes the pipe table and no longer forbids tables", () => {
    expect(prompt).toContain("| --- | --- |");
    expect(prompt).not.toContain("Do NOT use tables");
  });

  it("asks for the picture places, https links and one code block, and says to add nothing else", () => {
    expect(prompt).toContain("![what the picture shows](IMAGE-1)");
    expect(prompt).toContain("https://");
    expect(prompt).toContain("inside one code block");
    expect(prompt).toContain("Write nothing before or after it");
    expect(prompt.endsWith("below this line)\n\n")).toBe(true);
  });

  it("includes an example that converts with no change reported and makes a body the schema accepts", () => {
    expect(prompt).toContain(AI_PROMPT_EXAMPLE);
    const folder = "blog/00000000-0000-4000-8000-000000000001/";
    const result = convertMarkdown(
      AI_PROMPT_EXAMPLE,
      { "IMAGE-1": { path: `${folder}gate.jpg`, alt: "The front gate of the project" } },
      [{ id: "00000000-0000-4000-8000-0000000000a1", slug: "registration-charges" }],
    );
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.title).toBe("Five things to check before you buy a flat");
    expect(bodySchema.safeParse(result.blocks).success).toBe(true);
    expect(result.blocks.map((block) => block.type)).toEqual([
      "paragraph",
      "key_points",
      "image",
      "heading",
      "list",
      "heading",
      "list",
      "quote",
      "table",
      "paragraph",
      "also_read",
    ]);
    expect(result.blocks.find((block) => block.type === "key_points")).toEqual({
      type: "key_points",
      items: [
        "Check the title deed",
        "Check the approved plan",
        "Ask for the occupancy certificate",
      ],
    });
    expect(result.blocks.at(-1)).toEqual({
      type: "also_read",
      post_id: "00000000-0000-4000-8000-0000000000a1",
    });
    const table = result.blocks.find((block) => block.type === "table");
    expect(table).toEqual({
      type: "table",
      header: ["Document", "Where to get it"],
      rows: [
        ["Sale deed", "The [sub-registrar office](https://example.com/offices)"],
        ["Encumbrance certificate", "The registration department"],
      ],
    });
  });
});

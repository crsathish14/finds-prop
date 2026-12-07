import { describe, expect, it } from "vitest";
import { convertLegalMarkdown } from "@/lib/legal-markdown/convert";
import { LEGAL_MD_LIMITS } from "@/lib/legal-markdown/limits";
import { legalToMarkdown } from "@/lib/legal-markdown/serialize";
import {
  LEGAL_BLOCKS_MAX,
  LEGAL_HEADING_MAX,
  LEGAL_LIST_ITEM_MAX,
  LEGAL_LIST_ITEMS_MAX,
  LEGAL_PARAGRAPH_MAX,
  LEGAL_SECTION_ID_MAX,
  LEGAL_SECTIONS_MAX,
  LEGAL_SUMMARY_MAX,
  LEGAL_TABLE_CAPTION_MAX,
  LEGAL_TABLE_CELL_MAX,
  LEGAL_TABLE_COLUMNS_MAX,
  LEGAL_TABLE_ROWS_MAX,
} from "../constants";
import { COOKIES } from "../content/cookies";
import { PRIVACY } from "../content/privacy";
import { REFUND } from "../content/refund";
import { TERMS } from "../content/terms";
import { legalInputSchema } from "../schemas";

describe("the Markdown converter and the legal feature agree", () => {
  it("uses the legal feature's limits", () => {
    expect({
      summary: LEGAL_MD_LIMITS.summary,
      sections: LEGAL_MD_LIMITS.sections,
      heading: LEGAL_MD_LIMITS.heading,
      anchor: LEGAL_MD_LIMITS.anchor,
      blocks: LEGAL_MD_LIMITS.blocks,
      paragraph: LEGAL_MD_LIMITS.paragraph,
      listItems: LEGAL_MD_LIMITS.listItems,
      listItem: LEGAL_MD_LIMITS.listItem,
      caption: LEGAL_MD_LIMITS.caption,
      columns: LEGAL_MD_LIMITS.columns,
      rows: LEGAL_MD_LIMITS.rows,
      cell: LEGAL_MD_LIMITS.cell,
    }).toEqual({
      summary: LEGAL_SUMMARY_MAX,
      sections: LEGAL_SECTIONS_MAX,
      heading: LEGAL_HEADING_MAX,
      anchor: LEGAL_SECTION_ID_MAX,
      blocks: LEGAL_BLOCKS_MAX,
      paragraph: LEGAL_PARAGRAPH_MAX,
      listItems: LEGAL_LIST_ITEMS_MAX,
      listItem: LEGAL_LIST_ITEM_MAX,
      caption: LEGAL_TABLE_CAPTION_MAX,
      columns: LEGAL_TABLE_COLUMNS_MAX,
      rows: LEGAL_TABLE_ROWS_MAX,
      cell: LEGAL_TABLE_CELL_MAX,
    });
  });

  it.each([
    ["privacy", PRIVACY],
    ["terms", TERMS],
    ["refund", REFUND],
    ["cookies", COOKIES],
  ] as const)(
    "turns the %s text in code into Markdown and back, and the schema accepts it",
    (kind, page) => {
      const back = convertLegalMarkdown(legalToMarkdown(page));
      expect(back.errors).toEqual([]);
      expect(back.warnings).toEqual([]);
      expect(back.document.summary).toBe(page.summary);
      expect(back.document.sections.map(({ heading, blocks }) => ({ heading, blocks }))).toEqual(
        page.sections.map(({ heading, blocks }) => ({ heading, blocks })),
      );
      if (kind === "cookies") return; // the cookie page is not editable, so it has no save
      const saved = legalInputSchema.safeParse({ kind, publish: false, ...back.document });
      expect(saved.success).toBe(true);
    },
  );

  it("makes text the save schema accepts, however odd the words", () => {
    const pasted = [
      "# Refund policy",
      "",
      "If we cannot give you what you paid for, we give your money back. **Read on.**",
      "",
      "## When we refund",
      "",
      "1. Before an ad starts",
      "2. If we stop an ad early",
      "",
      "| Case | Refund |",
      "| --- | --- |",
      "| Ad not started | All of it |",
      "| Ad stopped by us | The days left |",
      "",
      "## How to ask",
      "",
      "Write to [support](mailto:help@example.com) or see the [Terms](https://example.com/terms).",
    ].join("\n");
    const result = convertLegalMarkdown(pasted);
    expect(result.errors).toEqual([]);
    const saved = legalInputSchema.safeParse({
      kind: "privacy",
      publish: true,
      ...result.document,
    });
    expect(saved.success).toBe(true);
  });
});

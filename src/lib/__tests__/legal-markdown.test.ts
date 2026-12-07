import { describe, expect, it } from "vitest";
import { convertLegalMarkdown, EMPTY_CELL, legalAnchorOf } from "../legal-markdown/convert";
import { LEGAL_MD_LIMITS } from "../legal-markdown/limits";
import { legalToMarkdown, type LegalMdSource } from "../legal-markdown/serialize";

const codes = (items: readonly { code: string }[]): string[] => items.map((item) => item.code);

describe("convertLegalMarkdown: the shape of a page", () => {
  it("reads the text before the first ## as the summary and each ## as a section", () => {
    const result = convertLegalMarkdown(
      [
        "# Privacy Policy",
        "",
        "We ask for little and keep it safe.",
        "",
        "## Who we are",
        "",
        "findsprop is run from Chennai.",
        "",
        "## What we collect",
        "",
        "- Your mobile number",
        "- Your email address",
      ].join("\n"),
    );
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.document).toEqual({
      summary: "We ask for little and keep it safe.",
      sections: [
        {
          id: "who-we-are",
          heading: "Who we are",
          blocks: [{ type: "paragraph", text: "findsprop is run from Chennai." }],
        },
        {
          id: "what-we-collect",
          heading: "What we collect",
          blocks: [{ type: "list", items: ["Your mobile number", "Your email address"] }],
        },
      ],
    });
  });

  it("joins several summary paragraphs into one line", () => {
    const result = convertLegalMarkdown("First.\n\nSecond.\n\n## A\n\nText.");
    expect(result.document.summary).toBe("First. Second.");
  });

  it("joins the lines of one paragraph with a space", () => {
    const result = convertLegalMarkdown("Summary.\n\n## A\n\nline one\nline two");
    expect(result.document.sections[0]?.blocks).toEqual([
      { type: "paragraph", text: "line one line two" },
    ]);
  });

  it("works with Windows line endings and a byte order mark", () => {
    const result = convertLegalMarkdown("﻿Summary.\r\n\r\n## A\r\n\r\nText.\r\n");
    expect(result.errors).toEqual([]);
    expect(result.document.sections[0]?.blocks).toEqual([{ type: "paragraph", text: "Text." }]);
  });

  it("makes unique anchors from the headings", () => {
    const result = convertLegalMarkdown(
      "S.\n\n## Your rights\n\nA.\n\n## Your rights\n\nB.\n\n## 2024 changes\n\nC.",
    );
    expect(result.document.sections.map((section) => section.id)).toEqual([
      "your-rights",
      "your-rights-2",
      "section-3-2024-changes",
    ]);
  });
});

describe("convertLegalMarkdown: blocks", () => {
  it("reads numbered lists as lists and says the numbers are lost", () => {
    const result = convertLegalMarkdown("S.\n\n## A\n\n1. one\n2. two");
    expect(result.document.sections[0]?.blocks).toEqual([{ type: "list", items: ["one", "two"] }]);
    expect(codes(result.warnings)).toEqual(["numbered"]);
  });

  it("flattens a nested list and keeps a continued item whole", () => {
    const result = convertLegalMarkdown("S.\n\n## A\n\n- one\n  - inner\n- two\n  goes on");
    expect(result.document.sections[0]?.blocks).toEqual([
      { type: "list", items: ["one", "inner", "two goes on"] },
    ]);
    expect(codes(result.warnings)).toEqual(["nestedList"]);
  });

  it("reads a table, taking its caption from the section heading", () => {
    const result = convertLegalMarkdown(
      "S.\n\n## What we collect\n\n| Data | Why |\n| --- | :-: |\n| Phone | To sign you in |\n| Email | To reply |",
    );
    expect(result.errors).toEqual([]);
    expect(result.document.sections[0]?.blocks).toEqual([
      {
        type: "table",
        caption: "What we collect",
        head: ["Data", "Why"],
        rows: [
          ["Phone", "To sign you in"],
          ["Email", "To reply"],
        ],
      },
    ]);
  });

  it("names a table by a Table: line right above it", () => {
    const result = convertLegalMarkdown(
      "S.\n\n## Cookies\n\nTable: The cookies we set\n\n| Name | Use |\n| --- | --- |\n| sid | Sign-in |",
    );
    expect(result.document.sections[0]?.blocks).toEqual([
      {
        type: "table",
        caption: "The cookies we set",
        head: ["Name", "Use"],
        rows: [["sid", "Sign-in"]],
      },
    ]);
  });

  it("fills an empty cell and reshapes a ragged row, and says so", () => {
    const result = convertLegalMarkdown(
      "S.\n\n## A\n\n| One | Two |\n| --- | --- |\n| a |  |\n| b | c | d |",
    );
    const table = result.document.sections[0]?.blocks[0];
    expect(table).toMatchObject({
      rows: [
        ["a", EMPTY_CELL],
        ["b", "c"],
      ],
    });
    expect(codes(result.warnings)).toEqual(["tableShape", "emptyCell"]);
  });

  it("keeps an escaped pipe inside a cell", () => {
    const result = convertLegalMarkdown(
      "S.\n\n## A\n\n| One | Two |\n| --- | --- |\n| a \\| b | c |",
    );
    expect(result.document.sections[0]?.blocks[0]).toMatchObject({ rows: [["a | b", "c"]] });
  });
});

describe("convertLegalMarkdown: plain text only", () => {
  it("takes bold, italic and code marks off the words and reports the count once", () => {
    const result = convertLegalMarkdown("S.\n\n## A\n\nWe **never** sell _your_ data, `ever`.");
    expect(result.document.sections[0]?.blocks).toEqual([
      { type: "paragraph", text: "We never sell your data, ever." },
    ]);
    expect(result.warnings).toEqual([{ code: "formatting", line: null, count: 3 }]);
  });

  it("writes a link out as label (address) so no address is lost", () => {
    const result = convertLegalMarkdown(
      "S.\n\n## A\n\nRead the [Terms](https://findsprop.com/terms) or write to [a@b.com](mailto:a@b.com) or <https://x.example/a_b_c>.",
    );
    expect(result.document.sections[0]?.blocks).toEqual([
      {
        type: "paragraph",
        text: "Read the Terms (https://findsprop.com/terms) or write to a@b.com or https://x.example/a_b_c.",
      },
    ]);
    expect(result.warnings).toEqual([{ code: "link", line: null, count: 1 }]);
  });

  it("keeps a plain word with underscores and an escaped mark as they are", () => {
    const result = convertLegalMarkdown("S.\n\n## A\n\nsnake_case_word and 2 \\* 3 and a\\_b");
    expect(result.document.sections[0]?.blocks).toEqual([
      { type: "paragraph", text: "snake_case_word and 2 * 3 and a_b" },
    ]);
  });

  it("drops HTML, keeps an image's description and reports both", () => {
    const result = convertLegalMarkdown(
      "S.\n\n## A\n\nHello <b>there</b><script>alert(1)</script> ![the logo](x.png)",
    );
    expect(result.document.sections[0]?.blocks).toEqual([
      { type: "paragraph", text: "Hello there the logo" },
    ]);
    expect(codes(result.warnings)).toEqual(["html", "image"]);
  });

  it("turns a quote and a code block into paragraphs and drops a rule", () => {
    const result = convertLegalMarkdown(
      "S.\n\n## A\n\n> quoted words\n\n```\ncode here\n```\n\n---\n\nAfter.",
    );
    expect(result.document.sections[0]?.blocks).toEqual([
      { type: "paragraph", text: "quoted words" },
      { type: "paragraph", text: "code here" },
      { type: "paragraph", text: "After." },
    ]);
    expect(codes(result.warnings)).toEqual(["quote", "codeBlock", "rule"]);
  });

  it("never lets a control or private-use character through", () => {
    const result = convertLegalMarkdown("S.\n\n## A\n\nbad\u0000​chars\there");
    const block = result.document.sections[0]?.blocks[0];
    expect(block).toEqual({ type: "paragraph", text: "badchars here" });
  });

  it("reads a # title only when it comes first; a later one starts a section", () => {
    const first = convertLegalMarkdown("# Title\n\nS.\n\n## A\n\nText.");
    expect(first.warnings).toEqual([]);
    const later = convertLegalMarkdown("S.\n\n# Another\n\nText.");
    expect(later.document.sections[0]?.heading).toBe("Another");
    expect(codes(later.warnings)).toEqual(["titleLater"]);
  });

  it("reads ### as a paragraph, because a page has one level of heading", () => {
    const result = convertLegalMarkdown("S.\n\n## A\n\n### Small heading\n\nText.");
    expect(result.document.sections[0]?.blocks).toEqual([
      { type: "paragraph", text: "Small heading" },
      { type: "paragraph", text: "Text." },
    ]);
    expect(result.warnings).toEqual([{ code: "headingDeep", line: 5, count: 3 }]);
  });
});

describe("convertLegalMarkdown: limits", () => {
  it("asks for a summary and for a section", () => {
    expect(codes(convertLegalMarkdown("## A\n\nText.").errors)).toEqual(["summaryMissing"]);
    expect(codes(convertLegalMarkdown("Only a summary.").errors)).toEqual(["noSections"]);
    expect(codes(convertLegalMarkdown("").errors)).toEqual(["summaryMissing", "noSections"]);
  });

  it("says which line a block before the first heading is on", () => {
    const result = convertLegalMarkdown("S.\n\n- a list\n\n## A\n\nText.");
    expect(result.errors).toEqual([{ code: "blockBeforeHeading", line: 3, detail: "list" }]);
  });

  it("refuses a section with nothing in it", () => {
    const result = convertLegalMarkdown("S.\n\n## Empty\n\n## Full\n\nText.");
    expect(result.errors).toEqual([{ code: "emptySection", line: 3 }]);
  });

  it("splits a very long paragraph at sentence ends and says so", () => {
    const sentence = `${"word ".repeat(100).trim()}. `;
    const long = sentence.repeat(Math.ceil((LEGAL_MD_LIMITS.paragraph * 2) / sentence.length));
    const result = convertLegalMarkdown(`S.\n\n## A\n\n${long.trim()}`);
    const blocks = result.document.sections[0]?.blocks ?? [];
    expect(blocks.length).toBeGreaterThan(1);
    for (const block of blocks) {
      expect(block.type === "paragraph" && block.text.length <= LEGAL_MD_LIMITS.paragraph).toBe(
        true,
      );
    }
    expect(codes(result.warnings)).toEqual(["split"]);
  });

  it("splits a list of more than 40 items and refuses an item that is too long", () => {
    const items = Array.from({ length: 45 }, (_unused, place) => `- item ${place + 1}`).join("\n");
    const result = convertLegalMarkdown(`S.\n\n## A\n\n${items}`);
    expect(result.document.sections[0]?.blocks.map((block) => block.type)).toEqual([
      "list",
      "list",
    ]);
    expect(codes(result.warnings)).toEqual(["split"]);

    const tooLong = convertLegalMarkdown(`S.\n\n## A\n\n- ${"x".repeat(1001)}`);
    expect(codes(tooLong.errors)).toContain("itemTooLong");
  });

  it("refuses a heading, a summary, a table or a page that is too big", () => {
    expect(codes(convertLegalMarkdown(`S.\n\n## ${"h".repeat(121)}\n\nText.`).errors)).toEqual([
      "headingTooLong",
      "noSections",
    ]);
    expect(codes(convertLegalMarkdown(`${"s".repeat(601)}\n\n## A\n\nText.`).errors)).toEqual([
      "summaryTooLong",
    ]);
    const wide = `| ${Array.from({ length: 7 }, (_unused, place) => `c${place}`).join(" | ")} |`;
    const separator = `| ${Array.from({ length: 7 }, () => "---").join(" | ")} |`;
    expect(
      codes(convertLegalMarkdown(`S.\n\n## A\n\n${wide}\n${separator}\n${wide}`).errors),
    ).toContain("tableTooBig");
    const sections = Array.from({ length: 31 }, (_unused, place) => `## S${place}\n\nText.`).join(
      "\n\n",
    );
    expect(codes(convertLegalMarkdown(`S.\n\n${sections}`).errors)).toEqual(["tooManySections"]);
    expect(codes(convertLegalMarkdown("x".repeat(LEGAL_MD_LIMITS.input + 1)).errors)).toEqual([
      "inputTooBig",
    ]);
  });
});

describe("legalAnchorOf", () => {
  it("makes lower case words joined by hyphens and drops accents", () => {
    expect(legalAnchorOf("Your Rights & Choices", 1, new Set())).toBe("your-rights-choices");
    expect(legalAnchorOf("Café policy", 1, new Set())).toBe("cafe-policy");
  });

  it("starts with a letter and stays within the limit", () => {
    expect(legalAnchorOf("வணக்கம்", 4, new Set())).toBe("section-4");
    expect(legalAnchorOf("a ".repeat(100), 1, new Set()).length).toBeLessThanOrEqual(
      LEGAL_MD_LIMITS.anchor,
    );
  });
});

describe("legalToMarkdown", () => {
  const source: LegalMdSource = {
    summary: "A short summary.",
    sections: [
      {
        heading: "What we collect",
        blocks: [
          { type: "paragraph", text: "Plain words." },
          { type: "list", items: ["Phone", "Email"] },
          {
            type: "table",
            caption: "What we collect",
            head: ["Data", "Why"],
            rows: [["Phone", "Sign in"]],
          },
          {
            type: "table",
            caption: "How long we keep it",
            head: ["Data", "Period"],
            rows: [["Phone", "2 years"]],
          },
        ],
      },
    ],
  };

  it("writes the summary first, ## headings, lists, tables and a Table: line only when needed", () => {
    expect(legalToMarkdown(source)).toBe(
      [
        "A short summary.",
        "",
        "## What we collect",
        "",
        "Plain words.",
        "",
        "- Phone",
        "- Email",
        "",
        "| Data | Why |",
        "| --- | --- |",
        "| Phone | Sign in |",
        "",
        "Table: How long we keep it",
        "",
        "| Data | Period |",
        "| --- | --- |",
        "| Phone | 2 years |",
        "",
      ].join("\n"),
    );
  });

  it("converts back to the same page", () => {
    const back = convertLegalMarkdown(legalToMarkdown(source));
    expect(back.errors).toEqual([]);
    expect(back.warnings).toEqual([]);
    expect(back.document.summary).toBe(source.summary);
    expect(back.document.sections.map(({ heading, blocks }) => ({ heading, blocks }))).toEqual(
      source.sections,
    );
  });

  it("escapes every mark and line start so odd words come back unchanged", () => {
    const odd: LegalMdSource = {
      summary: "# Not a heading, 5 * 6, and [a](b)",
      sections: [
        {
          heading: "Odd *words*",
          blocks: [
            { type: "paragraph", text: "- not a list" },
            { type: "paragraph", text: "1. not numbered" },
            { type: "paragraph", text: "> not a quote" },
            { type: "paragraph", text: "---" },
            { type: "paragraph", text: "a `tick`, _under_, ~~strike~~, <b>tag</b>, back\\slash" },
            { type: "paragraph", text: "keeps snake_case and https://x.example/a_b_c" },
            { type: "list", items: ["- dash first", "**bold**"] },
            { type: "table", caption: "Odd *words*", head: ["A|B", "C"], rows: [["1. x", "_y_"]] },
          ],
        },
      ],
    };
    const back = convertLegalMarkdown(legalToMarkdown(odd));
    expect(back.errors).toEqual([]);
    expect(back.warnings).toEqual([]);
    expect(back.document.summary).toBe(odd.summary);
    expect(back.document.sections.map(({ heading, blocks }) => ({ heading, blocks }))).toEqual(
      odd.sections,
    );
  });
});

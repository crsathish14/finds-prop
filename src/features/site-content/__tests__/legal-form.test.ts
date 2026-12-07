import { describe, expect, it } from "vitest";
import messages from "@/i18n/messages/en.json";
import { EDITABLE_LEGAL_KINDS } from "@/features/legal/constants";
import { legalDocument } from "@/features/legal/documents";
import { legalInputSchema } from "@/features/legal/schemas";
import type { Translate } from "@/lib/format";
import {
  convertLegalMarkdown,
  type LegalMdError,
  type LegalMdErrorCode,
  type LegalMdWarning,
  type LegalMdWarningCode,
} from "@/lib/legal-markdown/convert";
import { legalToMarkdown } from "@/lib/legal-markdown/serialize";
import { errorText, payloadOf, problemLines, warningText } from "../legal-form";

/** A translator that reads en.json the way the app does: a dotted key, and {name} filled in. */
const translate: Translate = (key, values = {}) => {
  const found = key
    .split(".")
    .reduce<unknown>(
      (node, part) => (node as Record<string, unknown> | undefined)?.[part],
      messages,
    );
  if (typeof found !== "string") throw new Error(`no message for ${key}`);
  return found.replace(/\{(\w+)\}/g, (_whole, name: string) => String(values[name] ?? `{${name}}`));
};

describe("UT-legal-form: the editor's own list of pages (ADR-151, ADR-240)", () => {
  it("is the legal feature's list of editable pages", () => {
    expect([...EDITABLE_LEGAL_KINDS]).toEqual(["privacy", "terms", "refund"]);
  });
});

describe("UT-legal-form: the payload of a save", () => {
  it("is the page as the converter made it, and the schema accepts every page the code holds", () => {
    for (const kind of EDITABLE_LEGAL_KINDS) {
      const read = convertLegalMarkdown(legalToMarkdown(legalDocument(kind)));
      expect(read.errors, kind).toEqual([]);
      const payload = payloadOf(kind, read.document, false);
      expect(payload).toEqual({
        kind,
        publish: false,
        summary: read.document.summary,
        sections: read.document.sections,
      });
      expect(legalInputSchema.safeParse(payload).success, kind).toBe(true);
    }
  });
});

describe("UT-legal-form: the sentences for what the conversion changed", () => {
  const warnings: Record<LegalMdWarningCode, LegalMdWarning> = {
    titleLater: { code: "titleLater", line: 4 },
    headingDeep: { code: "headingDeep", line: 4, count: 3 },
    numbered: { code: "numbered", line: 4 },
    nestedList: { code: "nestedList", line: 4, count: 2 },
    formatting: { code: "formatting", line: null, count: 5 },
    link: { code: "link", line: null, count: 2 },
    image: { code: "image", line: 4, detail: "the logo" },
    html: { code: "html", line: 4 },
    codeBlock: { code: "codeBlock", line: 4 },
    quote: { code: "quote", line: 4 },
    rule: { code: "rule", line: null, count: 2 },
    split: { code: "split", line: 4, detail: "paragraph", count: 3 },
    emptyCell: { code: "emptyCell", line: null, count: 2 },
    tableShape: { code: "tableShape", line: 4 },
  };

  it.each(Object.values(warnings))(
    "says what a $code change did, with no blank placeholder",
    (note) => {
      const text = warningText(translate, note);
      expect(text.length).toBeGreaterThan(10);
      expect(text).not.toMatch(/\{\w+\}/);
    },
  );

  it("names the line and the count where they matter", () => {
    expect(warningText(translate, warnings.quote)).toContain("Line 4");
    expect(warningText(translate, warnings.formatting)).toContain("5 ");
    expect(warningText(translate, warnings.image)).toContain("the logo");
  });

  it("tells a cut paragraph from a cut list", () => {
    expect(warningText(translate, warnings.split)).toContain("paragraph");
    expect(warningText(translate, { code: "split", line: 4, detail: "list", count: 2 })).toContain(
      "list",
    );
  });
});

describe("UT-legal-form: the sentences for what stops a save", () => {
  const errors: Record<LegalMdErrorCode, LegalMdError> = {
    inputTooBig: { code: "inputTooBig", line: null, count: 120000 },
    summaryMissing: { code: "summaryMissing", line: null },
    summaryTooLong: { code: "summaryTooLong", line: null, count: 700 },
    blockBeforeHeading: { code: "blockBeforeHeading", line: 3, detail: "list" },
    noSections: { code: "noSections", line: null },
    emptySection: { code: "emptySection", line: 3 },
    headingTooLong: { code: "headingTooLong", line: 3, count: 130 },
    tooManySections: { code: "tooManySections", line: null, count: 31 },
    tooManyBlocks: { code: "tooManyBlocks", line: 3, count: 41 },
    itemTooLong: { code: "itemTooLong", line: 3, count: 1200 },
    tableTooBig: { code: "tableTooBig", line: 3, detail: "columns", count: 7 },
    cellTooLong: { code: "cellTooLong", line: 3, count: 500 },
  };

  it.each(Object.values(errors))("says what to change for a $code problem", (note) => {
    const text = errorText(translate, note);
    expect(text.length).toBeGreaterThan(10);
    expect(text).not.toMatch(/\{\w+\}/);
  });

  it("gives the limit with the size that passed it", () => {
    expect(errorText(translate, errors.summaryTooLong)).toBe(
      "The summary is 700 characters long; the most is 600.",
    );
    expect(errorText(translate, errors.tableTooBig)).toBe(
      "Line 3: this table has 7 columns; the most is 6.",
    );
    expect(errorText(translate, { code: "tableTooBig", line: 3, detail: "rows", count: 70 })).toBe(
      "Line 3: this table has 70 rows; the most is 60.",
    );
  });
});

describe("UT-legal-form: the server's problems as sentences", () => {
  const document = convertLegalMarkdown(
    "S.\n\n## Who we are\n\nText.\n\n## What we keep\n\nText.",
  ).document;

  it("says which part of the page each is about", () => {
    expect(
      problemLines(translate, document, {
        summary: "This field is required.",
        "sections.1.blocks.0.text": "This field is required.",
        sections: "Too many.",
      }),
    ).toEqual([
      "The summary: This field is required.",
      "Section 2, What we keep: This field is required.",
      "The page: Too many.",
    ]);
  });

  it("falls back to the page when a section is not there", () => {
    expect(problemLines(translate, document, { "sections.9.heading": "Odd." })).toEqual([
      "The page: Odd.",
    ]);
  });
});

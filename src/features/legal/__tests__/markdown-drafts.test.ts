import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { convertLegalMarkdown } from "@/lib/legal-markdown/convert";
import { legalInputSchema } from "../schemas";

/**
 * The owner pastes these drafts into the admin (docs/legal/legal-pages-markdown-drafts.md, ADR-240). If a draft stops
 * reading cleanly, the owner would meet a problem or an unwanted change the moment they paste it.
 */
const FILE = readFileSync(join(process.cwd(), "docs/legal/legal-pages-markdown-drafts.md"), "utf8");

/** The fenced `markdown` blocks, in the order they appear in the file. */
const BLOCKS = [...FILE.matchAll(/```markdown\n([\s\S]*?)\n```/g)].map((match) => match[1] ?? "");

describe("the draft legal texts to paste", () => {
  it("holds three texts: Privacy, Terms and Refund policy", () => {
    expect(BLOCKS).toHaveLength(3);
  });

  it.each([
    ["privacy", 0, "Privacy Policy"],
    ["terms", 1, "Terms of Use"],
    ["refund", 2, "Refund policy"],
  ] as const)("reads the %s text with no problem and no change", (kind, index, title) => {
    const text = BLOCKS[index] ?? "";
    expect(text.startsWith(`# ${title}\n`)).toBe(true);

    const result = convertLegalMarkdown(text);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.document.sections.length).toBeGreaterThan(2);

    const saved = legalInputSchema.safeParse({ kind, publish: false, ...result.document });
    expect(saved.success).toBe(true);
  });

  it("keeps the section headings of the placeholder pages, so the layout stays the approved one", () => {
    const privacy = convertLegalMarkdown(BLOCKS[0] ?? "").document.sections.map(
      (section) => section.heading,
    );
    expect(privacy).toEqual([
      "Who we are",
      "What we collect",
      "How we use it",
      "Who we share it with",
      "How long we keep it",
      "Your choices",
      "Cookies",
      "Security",
      "Changes",
      "Contact us",
    ]);
    const terms = convertLegalMarkdown(BLOCKS[1] ?? "").document.sections.map(
      (section) => section.heading,
    );
    expect(terms).toEqual([
      "Using findsprop",
      "Your account",
      "Listings and content",
      "Enquiries",
      "Builders and sponsors",
      "What you must not do",
      "Our responsibility",
      "Changes",
      "Governing law",
      "Contact us",
    ]);
  });

  it("names the data table in the privacy text", () => {
    const section = convertLegalMarkdown(BLOCKS[0] ?? "").document.sections.find(
      (section) => section.heading === "What we collect",
    );
    const table = section?.blocks.find((block) => block.type === "table");
    expect(table?.type === "table" ? table.caption : "").toBe(
      "What we collect, why, who sees it and how long we keep it",
    );
  });

  it("is marked as a draft that is not approved", () => {
    expect(FILE).toContain(
      "OWNER APPROVAL NEEDED. DRAFT, NOT REVIEWED BY A LAWYER. NOT PUBLISHED.",
    );
  });
});

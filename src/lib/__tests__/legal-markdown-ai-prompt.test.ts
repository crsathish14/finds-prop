import { describe, expect, it } from "vitest";
import { buildLegalAiPrompt, LEGAL_AI_PROMPT_EXAMPLE } from "../legal-markdown/ai-prompt";
import { convertLegalMarkdown } from "../legal-markdown/convert";
import { LEGAL_MD_LIMITS } from "../legal-markdown/limits";

describe("buildLegalAiPrompt (ADR-240)", () => {
  it("shows an example the converter reads with no change and no problem", () => {
    const result = convertLegalMarkdown(LEGAL_AI_PROMPT_EXAMPLE);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.document.sections.map((section) => section.heading)).toEqual([
      "Who we are",
      "What we keep",
      "Your choices",
    ]);
    expect(result.document.sections[1]?.blocks.map((block) => block.type)).toEqual([
      "list",
      "table",
    ]);
  });

  it("says every limit the converter enforces, read from the same numbers", () => {
    const prompt = buildLegalAiPrompt();
    for (const value of [
      LEGAL_MD_LIMITS.summary,
      LEGAL_MD_LIMITS.heading,
      LEGAL_MD_LIMITS.sections,
      LEGAL_MD_LIMITS.paragraph,
      LEGAL_MD_LIMITS.listItems,
      LEGAL_MD_LIMITS.listItem,
      LEGAL_MD_LIMITS.columns,
      LEGAL_MD_LIMITS.rows,
      LEGAL_MD_LIMITS.cell,
      LEGAL_MD_LIMITS.blocks,
    ]) {
      expect(prompt).toContain(value.toLocaleString("en-US"));
    }
  });

  it("ends where the writer's own text goes, and carries the example", () => {
    const prompt = buildLegalAiPrompt();
    expect(prompt.endsWith("My policy:\n")).toBe(true);
    expect(prompt).toContain(LEGAL_AI_PROMPT_EXAMPLE);
  });
});

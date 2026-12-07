import { TABLE_CAPTION_WORD } from "./limits";

/** A legal page's text as the serializer reads it: the legal feature's `LegalDocument` has this shape (and more). */
export type LegalMdSource = {
  summary: string;
  sections: readonly {
    heading: string;
    blocks: readonly (
      | { type: "paragraph"; text: string }
      | { type: "list"; items: readonly string[] }
      | {
          type: "table";
          caption: string;
          head: readonly string[];
          rows: readonly (readonly string[])[];
        }
    )[];
  }[];
};

/**
 * Plain text as Markdown the converter reads back as the same words: a backslash before every mark that could be read as
 * formatting, and before a line start that could be read as a heading, list, quote or rule. An underscore inside a word
 * (`snake_case`, a web address) is left alone, because the converter never reads it as a mark either.
 */
function escapeText(text: string, inCell = false): string {
  let escaped = text
    .replace(/\\/g, "\\\\")
    .replace(/([`*[<])/g, "\\$1")
    .replace(/(?<![A-Za-z0-9])_|_(?![A-Za-z0-9])/g, "\\_")
    .replace(/~~/g, "\\~\\~")
    .replace(/^([#>+-])/, "\\$1")
    .replace(/^(\d{1,9})([.)])/, "$1\\$2");
  if (inCell) escaped = escaped.replace(/\|/g, "\\|");
  return escaped;
}

/**
 * A legal page's text as Markdown, so the paste box opens on what is saved and the admin edits it (ADR-240). The summary
 * comes first, each section is a `##` heading, a table is named by a `Table:` line unless its caption is the section's
 * heading. Converting the result gives back the same words.
 */
export function legalToMarkdown(source: LegalMdSource): string {
  const out: string[] = [];
  if (source.summary.trim() !== "") out.push(escapeText(source.summary.trim()));
  for (const section of source.sections) {
    out.push(`## ${escapeText(section.heading)}`);
    for (const block of section.blocks) {
      if (block.type === "paragraph") {
        out.push(escapeText(block.text));
      } else if (block.type === "list") {
        out.push(block.items.map((item) => `- ${escapeText(item)}`).join("\n"));
      } else {
        const row = (cells: readonly string[]): string =>
          `| ${cells.map((cell) => escapeText(cell, true)).join(" | ")} |`;
        const table = [
          row(block.head),
          `| ${block.head.map(() => "---").join(" | ")} |`,
          ...block.rows.map(row),
        ].join("\n");
        out.push(
          block.caption === section.heading
            ? table
            : `${TABLE_CAPTION_WORD} ${escapeText(block.caption)}\n\n${table}`,
        );
      }
    }
  }
  return `${out.join("\n\n")}\n`;
}

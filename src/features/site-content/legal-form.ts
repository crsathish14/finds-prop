import type { Translate } from "@/lib/format";
import type { LegalMdDocument, LegalMdError, LegalMdWarning } from "@/lib/legal-markdown/convert";
import { LEGAL_MD_LIMITS } from "@/lib/legal-markdown/limits";

/** The legal pages the admin edits (ADR-151); a test keeps this the same as the legal feature's own list. */
export type LegalEditorKind = "privacy" | "terms" | "refund";

/** A page's text as the editor receives it (the legal feature's `LegalDocument` has this shape). */
export interface LegalPageText {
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
}

/**
 * What the legal editor does with the pasted text, apart from the screen so it can be tested on its own (ADR-240): the
 * payload a save sends and the sentences that say what the conversion changed or refused. Pure: no server code, so a
 * client island may import it. Every message key is written out in full, because the messages check does not follow
 * keys that are built.
 */

/** The payload a save sends: the page's summary and sections as the converter made them, and whether it goes live. */
export function payloadOf(
  kind: LegalEditorKind,
  document: LegalMdDocument,
  publish: boolean,
): Record<string, unknown> {
  return { kind, publish, summary: document.summary, sections: document.sections };
}

/** One change the conversion made, as a sentence. */
export function warningText(translate: Translate, note: LegalMdWarning): string {
  const line = note.line ?? 0;
  const count = note.count ?? 0;
  switch (note.code) {
    case "titleLater":
      return translate("admin.siteContent.legal.markdown.warnings.titleLater", { line });
    case "headingDeep":
      return translate("admin.siteContent.legal.markdown.warnings.headingDeep", { line });
    case "numbered":
      return translate("admin.siteContent.legal.markdown.warnings.numbered", { line });
    case "nestedList":
      return translate("admin.siteContent.legal.markdown.warnings.nestedList", { line, count });
    case "formatting":
      return translate("admin.siteContent.legal.markdown.warnings.formatting", { count });
    case "link":
      return translate("admin.siteContent.legal.markdown.warnings.link", { count });
    case "image":
      return translate("admin.siteContent.legal.markdown.warnings.image", {
        line,
        detail: note.detail ?? "",
      });
    case "html":
      return translate("admin.siteContent.legal.markdown.warnings.html", { line });
    case "codeBlock":
      return translate("admin.siteContent.legal.markdown.warnings.codeBlock", { line });
    case "quote":
      return translate("admin.siteContent.legal.markdown.warnings.quote", { line });
    case "rule":
      return translate("admin.siteContent.legal.markdown.warnings.rule", { count });
    case "split":
      return note.detail === "list"
        ? translate("admin.siteContent.legal.markdown.warnings.splitList", { line, count })
        : translate("admin.siteContent.legal.markdown.warnings.splitParagraph", { line, count });
    case "emptyCell":
      return translate("admin.siteContent.legal.markdown.warnings.emptyCell", { count });
    case "tableShape":
      return translate("admin.siteContent.legal.markdown.warnings.tableShape", { line });
  }
}

/** One problem that stops a save, as a sentence that says what to change. */
export function errorText(translate: Translate, note: LegalMdError): string {
  const line = note.line ?? 0;
  const count = note.count ?? 0;
  switch (note.code) {
    case "inputTooBig":
      return translate("admin.siteContent.legal.markdown.errors.inputTooBig", { count });
    case "summaryMissing":
      return translate("admin.siteContent.legal.markdown.errors.summaryMissing");
    case "summaryTooLong":
      return translate("admin.siteContent.legal.markdown.errors.summaryTooLong", {
        count,
        max: LEGAL_MD_LIMITS.summary,
      });
    case "blockBeforeHeading":
      return translate("admin.siteContent.legal.markdown.errors.blockBeforeHeading", { line });
    case "noSections":
      return translate("admin.siteContent.legal.markdown.errors.noSections");
    case "emptySection":
      return translate("admin.siteContent.legal.markdown.errors.emptySection", { line });
    case "headingTooLong":
      return translate("admin.siteContent.legal.markdown.errors.headingTooLong", {
        line,
        count,
        max: LEGAL_MD_LIMITS.heading,
      });
    case "tooManySections":
      return translate("admin.siteContent.legal.markdown.errors.tooManySections", {
        count,
        max: LEGAL_MD_LIMITS.sections,
      });
    case "tooManyBlocks":
      return translate("admin.siteContent.legal.markdown.errors.tooManyBlocks", {
        line,
        count,
        max: LEGAL_MD_LIMITS.blocks,
      });
    case "itemTooLong":
      return translate("admin.siteContent.legal.markdown.errors.itemTooLong", {
        line,
        count,
        max: LEGAL_MD_LIMITS.listItem,
      });
    case "tableTooBig":
      return note.detail === "rows"
        ? translate("admin.siteContent.legal.markdown.errors.tableTooManyRows", {
            line,
            count,
            max: LEGAL_MD_LIMITS.rows,
          })
        : translate("admin.siteContent.legal.markdown.errors.tableTooManyColumns", {
            line,
            count,
            max: LEGAL_MD_LIMITS.columns,
          });
    case "cellTooLong":
      return translate("admin.siteContent.legal.markdown.errors.cellTooLong", { line, count });
  }
}

/** Problems by the field path the server uses (`sections.2.blocks.0.text`), already in words. */
export type LegalProblems = Readonly<Record<string, string>>;

/**
 * The server's problems as sentences for the box: the converter and the save schema check the same rules, so a problem
 * from the server is rare (a rule changed, or the text changed under a stale page); each says which part of the page it
 * is about, by the summary or by the section's number and heading.
 */
export function problemLines(
  translate: Translate,
  document: LegalMdDocument,
  problems: LegalProblems,
): string[] {
  const lines: string[] = [];
  for (const [path, message] of Object.entries(problems)) {
    const parts = path.split(".");
    if (parts[0] === "summary") {
      lines.push(translate("admin.siteContent.legal.markdown.problem.summary", { message }));
      continue;
    }
    const place = parts[0] === "sections" && parts[1] !== undefined ? Number(parts[1]) : NaN;
    const section = Number.isInteger(place) ? document.sections[place] : undefined;
    lines.push(
      section
        ? translate("admin.siteContent.legal.markdown.problem.section", {
            number: place + 1,
            heading: section.heading,
            message,
          })
        : translate("admin.siteContent.legal.markdown.problem.page", { message }),
    );
  }
  return lines;
}

/**
 * LegalMarkdownPreview: the legal page as readers will see it, drawn from the text the admin pasted.
 * Purpose: the preview beside the Markdown box of the Privacy Policy, Terms of Use and Refund policy editor (ADR-240):
 *   the summary, then each section's heading (numbered, as on the public page) with its paragraphs, lists and tables.
 *   Owner: design system. It holds nothing: the page converts the text and passes the result and the words.
 * Props: document ({ summary, sections: { id, heading, blocks }[] }, or null when nothing can be shown), emptyText (said
 *   when there is nothing to show), className. The public page's own layout (the contents list, the version) is not
 *   drawn: this is the words, in the same type.
 * Responsive: one column; a table scrolls sideways inside its own box.
 * Accessibility: headings in order (level 3, under the editor's own headings); a table has a caption for screen readers
 *   and row and column headers; the scrolling table box can be reached with the keyboard.
 * States: empty, summary only, sections with each block kind.
 * Dependencies: Text, cn. Tests: legal-markdown-fields.test.tsx; Design Lab "Site content" (ADR-240).
 * UX reference: none; the public legal page (ADD-12) is the model. Every word is unapproved.
 */
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/cn";

type LegalPreviewBlock =
  | { type: "paragraph"; text: string }
  | { type: "list"; items: readonly string[] }
  | {
      type: "table";
      caption: string;
      head: readonly string[];
      rows: readonly (readonly string[])[];
    };

type LegalPreviewDocument = {
  summary: string;
  sections: readonly { id: string; heading: string; blocks: readonly LegalPreviewBlock[] }[];
};

type LegalMarkdownPreviewProps = {
  document: LegalPreviewDocument | null;
  emptyText: string;
  className?: string;
};

/** The id of a section's heading, which names the section for screen readers. */
const headingIdOf = (sectionId: string): string => "legal-preview-" + sectionId;

function PreviewBlock({ block }: { block: LegalPreviewBlock }) {
  if (block.type === "paragraph") return <Text className="mb-3">{block.text}</Text>;
  if (block.type === "list") {
    return (
      <ul className="mb-3 list-disc space-y-1 pl-6 text-body">
        {block.items.map((item, place) => (
          <li key={`${place}-${item}`}>{item}</li>
        ))}
      </ul>
    );
  }
  return (
    <div role="region" aria-label={block.caption} tabIndex={0} className="mb-3 overflow-x-auto">
      <table className="w-full border-collapse text-left text-small">
        <caption className="sr-only">{block.caption}</caption>
        <thead>
          <tr>
            {block.head.map((cell, place) => (
              <th
                key={`${place}-${cell}`}
                scope="col"
                className="border-b border-line-strong px-3 py-2 font-bold"
              >
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((row, rowPlace) => (
            <tr key={`${rowPlace}-${row.join("|")}`}>
              {row.map((cell, index) =>
                index === 0 ? (
                  <th
                    key={`${index}-${cell}`}
                    scope="row"
                    className="border-b border-line px-3 py-2 font-bold"
                  >
                    {cell}
                  </th>
                ) : (
                  <td
                    key={`${index}-${cell}`}
                    className="border-b border-line px-3 py-2 text-muted"
                  >
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LegalMarkdownPreview({ document, emptyText, className }: LegalMarkdownPreviewProps) {
  return (
    <div
      data-slot="legal-markdown-preview"
      className={cn("flex min-w-0 flex-col gap-4 text-small", className)}
    >
      {document === null ? (
        <p className="text-muted">{emptyText}</p>
      ) : (
        <>
          {document.summary === "" ? null : <Text className="font-medium">{document.summary}</Text>}
          {document.sections
            .map((section, index) => ({ section, number: index + 1 }))
            .map(({ section, number }) => (
              <section key={section.id} aria-labelledby={headingIdOf(section.id)}>
                <h3 id={headingIdOf(section.id)} className="mb-2 text-title font-bold text-ink">
                  {number}. {section.heading}
                </h3>
                {section.blocks.map((block, place) => (
                  <PreviewBlock key={`${section.id}-${place}`} block={block} />
                ))}
              </section>
            ))}
        </>
      )}
    </div>
  );
}

export { LegalMarkdownPreview };
export type { LegalMarkdownPreviewProps, LegalPreviewBlock, LegalPreviewDocument };

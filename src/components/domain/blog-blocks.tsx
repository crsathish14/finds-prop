/**
 * BlogBlocks: the body of a Blog article, drawn from its blocks.
 * Purpose: ADR-143 and ADR-144 store an article as a list of blocks (heading, paragraph, list, quote, image, table, key points, also read) and never as
 *   HTML. This draws them as the page's own elements, so the text is always React text and nothing the admin typed
 *   can become markup (R-SEC-10). Owner: design system. It holds no state and fetches nothing.
 * Links: a piece of text in a paragraph, a list item or a quote may hold `[label](address)` (ADR-169). It is drawn as
 *   an anchor built by React (never HTML): an address of this site as the site's own Link, an `https://` address in a new
 *   tab with rel="noopener noreferrer nofollow ugc" and a screen-reader notice "(opens in a new tab)". Anything that is
 *   not an allowed link stays text. Headings never hold links.
 * Key points (ADR-266): 3 to 5 short lines in a tinted box under a visible title ("Key points"). The title is a paragraph,
 *   not a heading, so the article's outline and its contents list are unchanged; the box is a named region.
 * Also read (ADR-266): the block holds only an article id. `alsoRead` maps an id to the title and address of that article
 *   as it is now; the page builds it from published articles only. An id with no entry (the article is a draft, archived,
 *   in Trash, gone, or this article itself) draws nothing, so a title that is not public is never shown.
 * Props: blocks (the article's blocks; the shapes are the ones in features/blog), imageUrl (turns a stored picture path
 *   into the address it is shown from), sizes (next/image `sizes` for a picture; the default fits the article column),
 *   priorityImage (the first picture is the first thing seen: load it early), alsoRead (see above), className. A block of a kind it does
 *   not know is left out, never drawn as text.
 * Section ids: each level-2 heading gets the id `section-1`, `section-2` and so on, in order (titles may be Tamil or
 *   repeat, so they are never used), and `scroll-mt-24` so a contents link does not land under the sticky header.
 *   `blogSectionsOf` lists them for the contents (BlogContents). The admin's Markdown preview draws the same ids.
 * Responsive: one column about 68 characters wide, centred, at every width (`className` can widen it to its parent); a picture is the width of the column and
 *   keeps a 16 : 10 shape; long words wrap instead of widening the page.
 * Accessibility: headings are level 2 and 3 (the article's title is the level 1, so the outline never skips a level);
 *   lists are real ul and ol lists; a quote is a blockquote with its credit in a cite element; a picture has the
 *   description the admin wrote as its alt text and an optional caption in a figcaption; paragraph line breaks are kept.
 * States: empty (nothing is drawn), each block kind, a picture missing or failed (illustrated tile).
 * Dependencies: CardCover, cn. Tests: blog-parts.test.tsx; Design Lab "Blog article parts" (ADR-143).
 * UX reference: none yet; drawn for the owner's approval (the Blog article page, ADR-143 section 4).
 */
import { useTranslations } from "next-intl";
import { Link } from "@/components/ui/link";
import { cn } from "@/lib/cn";
import { parseInline } from "@/lib/inline-links";
import { CardCover } from "./property-card-controls.client";

type BlogBlock =
  | { type: "heading"; level: 2 | 3; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; ordered: boolean; items: readonly string[] }
  | { type: "quote"; text: string; cite?: string | undefined }
  | { type: "image"; path: string; alt: string; caption?: string | undefined }
  | { type: "table"; header: readonly string[]; rows: readonly (readonly string[])[] }
  | { type: "key_points"; items: readonly string[] }
  | { type: "also_read"; post_id: string };

/** An article an "Also read" block can link to: its title and address as they are now. */
type AlsoReadTarget = { title: string; href: string };

type BlogBlocksProps = {
  blocks: readonly BlogBlock[];
  imageUrl: (path: string) => string;
  sizes?: string;
  priorityImage?: boolean;
  /** The published article behind each "Also read" block, by article id. A block whose id is missing here is not drawn. */
  alsoRead?: Readonly<Record<string, AlsoReadTarget>>;
  className?: string;
};

/** The level-2 headings of an article, with the id each one gets: what the contents list links to. */
function blogSectionsOf(blocks: readonly BlogBlock[]): { id: string; text: string }[] {
  const sections: { id: string; text: string }[] = [];
  for (const block of blocks) {
    if (block.type === "heading" && block.level === 2) {
      sections.push({ id: `section-${sections.length + 1}`, text: block.text });
    }
  }
  return sections;
}

const DEFAULT_SIZES = "(min-width: 1024px) 720px, 100vw";

/** A piece of article text: its words, and each `[label](address)` as a link (ADR-169). */
function InlineText({ text }: { text: string }) {
  const translate = useTranslations();
  const nodes = parseInline(text);
  if (nodes.every((node) => node.kind === "text")) return <>{text}</>;
  return (
    <>
      {nodes.map((node, index) => {
        if (node.kind === "text") return node.text;
        return node.external ? (
          <Link
            key={index}
            href={node.href}
            external
            ugc
            newTabLabel={translate("common.opensInNewTab")}
          >
            {node.label}
          </Link>
        ) : (
          <Link key={index} href={node.href}>
            {node.label}
          </Link>
        );
      })}
    </>
  );
}

function BlogBlocks({
  blocks,
  imageUrl,
  sizes = DEFAULT_SIZES,
  priorityImage = false,
  alsoRead = {},
  className,
}: BlogBlocksProps) {
  const translate = useTranslations();
  const firstImage = blocks.findIndex((block) => block.type === "image");
  const sectionIds = new Map(
    blocks
      .flatMap((block, index) => (block.type === "heading" && block.level === 2 ? [index] : []))
      .map((index, order) => [index, `section-${order + 1}`] as const),
  );
  return (
    <div
      data-slot="blog-blocks"
      className={cn("mx-auto flex w-full max-w-prose min-w-0 flex-col gap-5 text-ink", className)}
    >
      {blocks.map((block, index) => {
        const key = `${block.type}-${index}`;
        switch (block.type) {
          case "heading": {
            const Level = block.level === 2 ? "h2" : "h3";
            return (
              <Level
                key={key}
                id={sectionIds.get(index)}
                className={cn(
                  "mt-4 text-primary [overflow-wrap:anywhere]",
                  block.level === 2 && "scroll-mt-24",
                  block.level === 2 ? "text-h2" : "text-h3",
                )}
              >
                {block.text}
              </Level>
            );
          }
          case "paragraph":
            return (
              <p key={key} className="text-body whitespace-pre-line [overflow-wrap:anywhere]">
                <InlineText text={block.text} />
              </p>
            );
          case "list": {
            const List = block.ordered ? "ol" : "ul";
            return (
              <List
                key={key}
                className={cn(
                  "flex flex-col gap-2 pl-6 text-body",
                  block.ordered ? "list-decimal" : "list-disc",
                )}
              >
                {block.items.map((item, itemIndex) => (
                  <li key={`${key}-${itemIndex}`} className="[overflow-wrap:anywhere]">
                    <InlineText text={item} />
                  </li>
                ))}
              </List>
            );
          }
          case "quote":
            return (
              <blockquote
                key={key}
                className="flex flex-col gap-2 border-l-4 border-cta bg-canvas-sunken px-5 py-4"
              >
                <p className="text-lead whitespace-pre-line [overflow-wrap:anywhere]">
                  <InlineText text={block.text} />
                </p>
                {block.cite ? (
                  <cite className="text-small text-muted not-italic">{block.cite}</cite>
                ) : null}
              </blockquote>
            );
          case "table":
            return (
              <div
                key={key}
                data-slot="blog-table"
                // Tabbable so a keyboard user can scroll a wide table sideways. It scrolls inside its own box: `w-0 min-w-full`
                // makes its wide table count for nothing when a parent (a grid, a row) works out its own width, and `relative`
                // keeps the hidden "(opens in a new tab)" notes of links inside the box, so they cannot widen the page.
                tabIndex={0}
                role="region"
                aria-label={translate("blog.article.tableLabel", { place: index + 1 })}
                className="relative w-0 min-w-full overflow-x-auto rounded-lg border border-line"
              >
                <table className="w-full min-w-max border-collapse text-left text-body">
                  <thead className="bg-canvas-sunken">
                    <tr>
                      {block.header.map((cell, column) => (
                        <th
                          key={column}
                          scope="col"
                          className="border-b border-line px-4 py-3 text-small font-semibold text-ink"
                        >
                          <InlineText text={cell} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, rowIndex) => (
                      <tr key={rowIndex} className="border-b border-line last:border-b-0">
                        {row.map((cell, column) => (
                          <td key={column} className="min-w-32 px-4 py-3 align-top">
                            <InlineText text={cell} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "key_points":
            return (
              <section
                key={key}
                data-slot="blog-key-points"
                aria-label={translate("blog.article.keyPoints")}
                className="flex flex-col gap-3 rounded-lg border border-line bg-primary-tint p-5"
              >
                <p aria-hidden="true" className="text-h3 text-primary">
                  {translate("blog.article.keyPoints")}
                </p>
                <ul className="list-disc space-y-2 pl-6 text-body marker:text-primary">
                  {block.items.map((item, itemIndex) => (
                    <li key={itemIndex} className="[overflow-wrap:anywhere]">
                      <InlineText text={item} />
                    </li>
                  ))}
                </ul>
              </section>
            );
          case "also_read": {
            const target = alsoRead[block.post_id];
            if (!target) return null;
            return (
              <aside
                key={key}
                data-slot="blog-also-read"
                className="flex flex-col gap-1 rounded-lg border border-line bg-cta-tint p-4"
              >
                <p className="text-caption font-semibold text-muted">
                  {translate("blog.article.alsoRead")}
                </p>
                <Link href={target.href} className="text-h3 [overflow-wrap:anywhere]">
                  {target.title}
                </Link>
              </aside>
            );
          }
          case "image": {
            const priority = priorityImage && index === firstImage;
            return (
              <figure key={key} className="flex flex-col gap-2">
                <div className="relative aspect-16/10 overflow-hidden rounded-lg bg-canvas-sunken">
                  <CardCover
                    src={imageUrl(block.path)}
                    alt={block.alt}
                    sizes={sizes}
                    priority={priority}
                  />
                </div>
                {block.caption ? (
                  <figcaption className="text-caption text-muted">{block.caption}</figcaption>
                ) : null}
              </figure>
            );
          }
          default:
            return null;
        }
      })}
    </div>
  );
}

export { BlogBlocks, blogSectionsOf };
export type { AlsoReadTarget, BlogBlock };

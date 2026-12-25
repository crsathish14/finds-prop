/**
 * SearchLinkBlock: the block of search links just above the footer on the pages the admin chose.
 * Purpose: a compact, Magicbricks-style set of links the admin types (tabs, each with up to four headings of up to
 *   fifteen links), kept apart from the footer (ADR-268, owner approval 23 Dec 2026). Owner: design system. The caller
 *   passes everything in, already translated; the block makes no links or names of its own.
 * Props: tabs ({ id, name, groups: { heading, links: { label, href, external?, newTabLabel? }[] }[] }[]; the caller
 *   leaves out empty ones, and draws no block when none is left), label (names the region, already translated), words
 *   ({ seeMore, seeLess }, already translated), className.
 * Type sizes: tab names 16 px, headings 16 px semi-bold, links 14 px (the same as the footer).
 * Responsive: one column on phones with each heading's links in two columns, folding behind See more; from 768 px two
 *   headings side by side and from 1024 px four, every link shown.
 * Accessibility: a labelled region; tabs work with the keyboard and a screen reader (see SearchLinkTabs); every link
 *   stays in the HTML, also in tabs that are not selected and in folded lists. Every link and button is 44 px tall.
 * States: first tab selected at start, other tab selected, folded, open.
 * Dependencies: Container, SearchLinkTabs, cn. Tests: search-link-block.test.tsx; Design Lab "Navigation" (Search link block).
 * UX reference: ds-navigation, footer; the approved change is recorded in ADR-268.
 */
import { cn } from "@/lib/cn";
import { Container } from "./container";
import {
  SearchLinkTabs,
  type SearchLinkTab,
  type SearchLinkWords,
} from "./search-link-block.client";

type SearchLinkBlockProps = {
  tabs: SearchLinkTab[];
  label: string;
  words: SearchLinkWords;
  className?: string;
};

function SearchLinkBlock({ tabs, label, words, className }: SearchLinkBlockProps) {
  if (tabs.length === 0) return null;
  return (
    <section
      data-slot="search-link-block"
      aria-label={label}
      className={cn("border-t border-line bg-canvas-sunken", className)}
    >
      <Container className="py-6 md:py-8">
        <SearchLinkTabs tabs={tabs} words={words} tabsLabel={label} />
      </Container>
    </section>
  );
}

export { SearchLinkBlock };
export type { SearchLinkBlockProps };

/**
 * SearchLinkBlock: the block of search links just above the footer on the pages the admin chose, on the footer's dark surface.
 * Purpose: a compact, Magicbricks-style set of links the admin types (tabs, each with up to four headings of up to
 *   fifteen links), kept apart from the footer (ADR-268, owner approval 23 Dec 2026). Owner: design system. The caller
 *   passes everything in, already translated; the block makes no links or names of its own.
 * Props: tabs ({ id, name, groups: { heading, links: { label, href, external?, newTabLabel? }[] }[] }[]; the caller
 *   leaves out empty ones, and draws no block when none is left), label (names the region, already translated), words
 *   ({ seeMore, seeLess }, already translated), className.
 * Type sizes: tab names 16 px, headings 16 px semi-bold, links 14 px (the same as the footer).
 * Surface: the footer's dark tokens (bg-dark, on-dark text), sitting directly on the footer with only a thin line
 *   (border-dark-line) between them, so both read as one dark area (ADR-269).
 * Responsive: one column on phones with each heading's links in two columns, folding behind See more; from 768 px two
 *   equal columns of headings and from 1024 px four, every link shown as a compact vertical list (28 px rows from
 *   768 px on precise pointers, 44 px otherwise).
 * Accessibility: a labelled region (the dark surface switches the focus ring to the light copper); tabs work with the keyboard and a screen reader (see SearchLinkTabs); every link
 *   stays in the HTML, also in tabs that are not selected and in folded lists. Every link and button is 44 px tall except links from 768 px on precise pointers (28 px).
 * States: first tab selected at start, other tab selected, folded, open.
 * Dependencies: Container, SearchLinkTabs, cn. Tests: search-link-block.test.tsx; Design Lab "Navigation" (Search link block).
 * UX reference: ds-navigation, footer; the approved changes are recorded in ADR-268 and ADR-269.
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
      className={cn("on-dark border-b border-dark-line bg-dark text-on-dark", className)}
    >
      <Container className="py-4 md:py-6">
        <SearchLinkTabs tabs={tabs} words={words} tabsLabel={label} />
      </Container>
    </section>
  );
}

export { SearchLinkBlock };
export type { SearchLinkBlockProps };

/**
 * BlogHomesCard and BlogPostPropertyCard: the two cards under an article's contents list (ADR-264).
 * Purpose: lead a reader of an article to homes of the article's city (the results page, filtered), and to posting
 *   their own property. Owner: design system. Both hold no state and fetch nothing; the page decides whether each
 *   shows and passes the words already translated and the addresses already made.
 * Props: BlogHomesCard: title ("Find homes in Chennai"), links ({ label, href }[], at least one; the card is left out
 *   by the page when it has none). BlogPostPropertyCard: title ("Selling or renting your property?"), actionLabel
 *   ("Post property"), href (where the header's Post property button goes). Both take className.
 * Responsive: the page puts them in the right column from 1024 px, under "In this article", and after the article
 *   below it. The card is as wide as its place.
 * Accessibility: each card is a labelled region (a level-2 heading names it); the links are plain links with their
 *   whole words ("Apartments for sale in Chennai"); the button is a link styled as a button.
 * States: homes with a few links or one; the post card. Long link words wrap. The post button is the page's one
 *   accent (copper) button (R-FE-08); the header's Post property button is an outline one.
 * Dependencies: Button, Link, cn. Tests: blog-parts.test.tsx; Design Lab "Blog article parts" (ADR-264).
 * UX reference: none yet; drawn for the owner's approval (the Blog article page, ADR-264).
 */
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";
import { cn } from "@/lib/cn";

const CARD = "flex flex-col gap-3 rounded-lg border border-line bg-surface p-5";

type BlogHomesCardProps = {
  title: string;
  links: readonly { label: string; href: string }[];
  className?: string;
};

function BlogHomesCard({ title, links, className }: BlogHomesCardProps) {
  const titleId = useId();
  return (
    <section data-slot="blog-homes-card" aria-labelledby={titleId} className={cn(CARD, className)}>
      <h2 id={titleId} className="text-h3 text-primary">
        {title}
      </h2>
      <ul className="flex flex-col gap-2 text-small">
        {links.map((link) => (
          <li key={link.href} className="[overflow-wrap:anywhere]">
            <Link href={link.href} variant="nav" className="font-normal hover:underline">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

type BlogPostPropertyCardProps = {
  title: string;
  actionLabel: string;
  href: string;
  className?: string;
};

function BlogPostPropertyCard({ title, actionLabel, href, className }: BlogPostPropertyCardProps) {
  const titleId = useId();
  return (
    <section
      data-slot="blog-post-property-card"
      aria-labelledby={titleId}
      className={cn(CARD, className)}
    >
      <h2 id={titleId} className="text-h3 text-primary">
        {title}
      </h2>
      <Button asChild variant="accent" className="self-start">
        <Link href={href} className="no-underline">
          {actionLabel}
        </Link>
      </Button>
    </section>
  );
}

export { BlogHomesCard, BlogPostPropertyCard };

/**
 * BlogContents: the "In this article" list of an article page: one link for each level-2 heading of the body.
 * Purpose: long articles are easier to read when a reader can see the sections and jump to one (ADR-261). Owner: design
 *   system. It holds no state and fetches nothing; the page passes the sections (BlogBlocks' `blogSectionsOf`, whose ids
 *   match the headings in the body, `section-1`, `section-2`, ...) and the words, already translated. The page leaves
 *   it out when an article has fewer than three sections.
 * Props: sections ({ id, text }[] in reading order), title (the heading words, "In this article"), variant ("rail":
 *   always open, for the side column from 1024 px; "collapsible": closed until tapped, for under 1024 px), className.
 * Responsive: the page shows the rail from 1024 px (sticky, beside the text) and the collapsible one below it, under the
 *   cover; each is hidden by the page at the other size. A long title wraps.
 * Accessibility: a nav landmark named by its heading; an ordered list of links to in-page anchors; the collapsible one is
 *   a native details and summary (a button that announces expanded or collapsed; Enter and Space; no script). The
 *   anchors carry `scroll-mt-24` in the body, so a jump does not land under the sticky header.
 * States: rail, collapsible closed and open, link hover and focus, one section or many, a long title.
 * Dependencies: Accordion item, Icon, Link, cn, React useId. Tests: blog-parts.test.tsx; Design Lab "Blog article parts"
 *   (ADR-261).
 * UX reference: none yet; drawn for the owner's approval (the Blog article page, ADR-261).
 */
import { ChevronDown } from "lucide-react";
import { useId } from "react";
import { AccordionItem } from "@/components/patterns/accordion";
import { Icon } from "@/components/ui/icon";
import { Link } from "@/components/ui/link";
import { cn } from "@/lib/cn";

type BlogContentsSection = { id: string; text: string };

type BlogContentsProps = {
  sections: readonly BlogContentsSection[];
  title: string;
  variant: "rail" | "collapsible";
  className?: string;
};

function SectionList({ sections }: { sections: readonly BlogContentsSection[] }) {
  return (
    <ol className="flex list-decimal flex-col gap-2 ps-6 text-small text-ink marker:text-muted">
      {sections.map((section) => (
        <li key={section.id} className="[overflow-wrap:anywhere]">
          <Link href={`#${section.id}`} variant="nav" className="font-normal hover:underline">
            {section.text}
          </Link>
        </li>
      ))}
    </ol>
  );
}

function BlogContents({ sections, title, variant, className }: BlogContentsProps) {
  const titleId = useId();
  if (variant === "collapsible") {
    return (
      <nav
        data-slot="blog-contents"
        aria-labelledby={titleId}
        className={cn("rounded-lg border border-line bg-surface", className)}
      >
        <AccordionItem className="group border-b-0">
          <summary
            className={cn(
              "flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 rounded-lg px-4 py-3 [&::-webkit-details-marker]:hidden",
              "text-overline text-muted transition-colors duration-(--dur-fast) hover:text-primary",
              "outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary",
            )}
          >
            <span id={titleId}>{title}</span>
            <Icon
              icon={ChevronDown}
              className="shrink-0 transition-transform duration-(--dur-fast) group-open:rotate-180"
            />
          </summary>
          <div className="px-4 pb-4">
            <SectionList sections={sections} />
          </div>
        </AccordionItem>
      </nav>
    );
  }
  return (
    <nav
      data-slot="blog-contents"
      aria-labelledby={titleId}
      className={cn("flex flex-col gap-3  rounded-lg border border-line bg-surface p-5", className)}
    >
      <p id={titleId} className="text-overline text-muted">
        {title}
      </p>
      <SectionList sections={sections} />
    </nav>
  );
}

export { BlogContents };
export type { BlogContentsSection };

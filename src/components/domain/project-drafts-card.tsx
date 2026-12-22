/**
 * ProjectDraftsCard: the builder's unfinished projects on the Projects page, "Continue where you stopped".
 * Purpose: each draft with when it was saved, how many days are left before it is removed, Continue and Delete draft
 *   (builder posting plan sections 3 and 11: 2 open drafts at most, a draft untouched for 3 months is deleted; ADR-252).
 *   Owner: design system. It holds no state: the page passes the rows and what Delete draft does, already translated.
 * Props: heading, headingAs (heading level, "h2" by default), intro (a line under the heading), items ({ id, name, meta,
 *   saved, daysLeft, soon, continueHref, continueText, continueFor, deleteText, deleteFor, onDelete, pending }), note
 *   (a line under the list, such as the limit of two drafts, with tone "info" or "warning"; the limit alert is the
 *   page's when a new draft is refused), className. `name` is the project's own name, or the page's "Untitled project"
 *   when it has none; `soon` marks a draft with few days left, so it is told in words and in the warning tone.
 * Responsive: the text above the buttons on phones; text and buttons on one line from 768 px. A long name is cut after
 *   two lines.
 * Accessibility: a list under a heading; the Continue link and the Delete draft button have a visible word followed by
 *   hidden text naming the draft; a draft being deleted keeps its row and disables its buttons; the days left are
 *   words with an icon, not colour alone.
 * States: one draft, two, a draft with few days left, no name, a very long name, deleting, the limit note.
 * Dependencies: Button, Link, Heading, Text, Badge, Icon, VisuallyHidden, cn.
 * Tests: project-steps.test.tsx; Design Lab "Builder" (builder posting plan, PR 4).
 * UX reference: builder-projects screen (the Draft tab) and the post-property drafts list.
 */
import { Clock } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Heading } from "@/components/ui/heading";
import { Icon } from "@/components/ui/icon";
import { Link } from "@/components/ui/link";
import { Text } from "@/components/ui/text";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { cn } from "@/lib/cn";

type ProjectDraftItem = {
  id: string;
  name: string;
  /** Under the name, such as "Residential · Apartment · Navalur, Chennai". */
  meta: string;
  /** When it was last changed, such as "Saved 20 Dec". */
  saved: string;
  /** How long is left, such as "86 days left". */
  daysLeft: string;
  /** True when few days are left: the days are drawn as a warning. */
  soon?: boolean;
  continueHref: string;
  continueText: string;
  continueFor: string;
  deleteText: string;
  deleteFor: string;
  onDelete: () => void;
  pending?: boolean;
};

type ProjectDraftsCardProps = {
  heading: ReactNode;
  headingAs?: "h2" | "h3";
  intro?: string;
  items: ProjectDraftItem[];
  note?: ReactNode;
  className?: string;
};

function ProjectDraftsCard({
  heading,
  headingAs = "h2",
  intro,
  items,
  note,
  className,
}: ProjectDraftsCardProps) {
  return (
    <section
      data-slot="project-drafts-card"
      className={cn("flex flex-col gap-4 rounded-xl border border-line bg-surface p-5", className)}
    >
      <div className="flex flex-col gap-1">
        <Heading as={headingAs} size="3">
          {heading}
        </Heading>
        {intro ? <Text tone="muted">{intro}</Text> : null}
      </div>
      <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between md:gap-4"
          >
            <div className="flex min-w-0 flex-col gap-1">
              <p className="line-clamp-2 font-bold break-words text-ink">{item.name}</p>
              <p className="text-small text-muted">{item.meta}</p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-caption text-subtle">{item.saved}</span>
                {item.soon ? (
                  <Badge tone="warning">
                    <Icon icon={Clock} size="sm" />
                    {item.daysLeft}
                  </Badge>
                ) : (
                  <span className="inline-flex items-center gap-1 text-caption text-subtle">
                    <Icon icon={Clock} size="sm" />
                    {item.daysLeft}
                  </span>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button asChild variant="secondary" size="sm">
                <Link
                  href={item.continueHref}
                  className="no-underline"
                  {...(item.pending ? { "aria-disabled": true, tabIndex: -1 } : {})}
                >
                  {item.continueText} <VisuallyHidden>{item.continueFor}</VisuallyHidden>
                </Link>
              </Button>
              <Button
                type="button"
                variant="danger-outline"
                size="sm"
                loading={item.pending ?? false}
                onClick={item.onDelete}
              >
                {item.deleteText} <VisuallyHidden>{item.deleteFor}</VisuallyHidden>
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {note}
    </section>
  );
}

export { ProjectDraftsCard };
export type { ProjectDraftItem, ProjectDraftsCardProps };

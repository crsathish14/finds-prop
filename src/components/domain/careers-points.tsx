/**
 * CareersPoints: the "How we work" part of the Careers page.
 * Purpose: a heading on the left and a few short points on the right (a bold first sentence and a line under it), so a
 *   visitor learns how the team works before they read the jobs (WEB-BL-022, ADR-271). Owner: design system. It holds
 *   no words, no state and fetches nothing: the page passes the heading and the points, already read from the site
 *   content.
 * Props: items (the points: each a title, a text or both; at most six are expected), heading (left out when missing, and
 *   then the points use the whole width), id (the heading's id, so the section around it can be named by it), className.
 * Responsive: one column on a phone (heading, then points one under the other); two columns of points from 768 px; from
 *   1024 px the heading takes the left third and the points the right two thirds.
 * Accessibility: the heading is a level-2 heading and each point's title a level-3 heading (level 2 when the section has
 *   no heading of its own, so the outline never skips a level). The points are a list.
 * States: with and without the heading; points with a title only, a text only or both; long words wrap.
 * Dependencies: SectionHead, Heading, cn.
 * Tests: careers-parts.test.tsx; Design Lab "Careers" (WEB-BL-022).
 * UX reference: none yet; drawn for the owner's approval (CAREERS_UI_PLAN.md, "How we work").
 */
import { SectionHead } from "@/components/domain/section-head";
import { cn } from "@/lib/cn";

type CareersItem = { title?: string | undefined; text?: string | undefined };

type CareersPointsProps = {
  items: readonly CareersItem[];
  heading?: string | undefined;
  id?: string | undefined;
  className?: string;
};

function CareersPoints({ items, heading, id, className }: CareersPointsProps) {
  const TitleTag = heading ? "h3" : "h2";
  return (
    <div
      data-slot="careers-points"
      className={cn(heading ? "grid gap-6 lg:grid-cols-3 lg:gap-10" : "", className)}
    >
      {heading ? <SectionHead title={heading} id={id} className="mb-0 lg:mb-0" /> : null}
      <ul className={cn("grid gap-6 md:grid-cols-2 md:gap-8", heading ? "lg:col-span-2" : "")}>
        {items.map((item, place) => (
          <li key={place} className="min-w-0 border-t-2 border-primary pt-4">
            {item.title ? (
              <TitleTag className="text-title text-primary [overflow-wrap:anywhere]">
                {item.title}
              </TitleTag>
            ) : null}
            {item.text ? (
              <p
                className={cn(
                  "text-body text-muted [overflow-wrap:anywhere]",
                  item.title ? "mt-2" : "",
                )}
              >
                {item.text}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export { CareersPoints };
export type { CareersItem, CareersPointsProps };

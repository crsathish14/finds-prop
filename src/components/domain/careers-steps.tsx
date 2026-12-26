/**
 * CareersSteps: the "How to apply" part of the Careers page.
 * Purpose: a heading and up to five numbered steps ("Choose a job", "Send your resume", "We get in touch"), so a visitor
 *   knows what happens after they apply (WEB-BL-022, ADR-271). Owner: design system. It holds no words of its own
 *   beyond the hidden "Step 1" label, no state, and fetches nothing: the page passes the heading and the steps,
 *   already read from the site content.
 * Props: items (the steps in order: each a title, a text or both), heading (left out when missing), id (the heading's id,
 *   so the section around it can be named by it), className.
 * Responsive: one column on a phone; two columns from 768 px; three from 1024 px (five steps wrap onto a second row).
 * Accessibility: an ordered list. Each number sits in a circle that is hidden from screen readers; a hidden "Step 1"
 *   says it instead, so the order is spoken even where a list without markers loses its numbering. The heading is a
 *   level-2 heading and each step's title a level-3 heading (level 2 when the section has no heading).
 * States: with and without the heading; steps with a title only, a text only or both; long words wrap.
 * Dependencies: SectionHead, cn, next-intl.
 * Tests: careers-parts.test.tsx; Design Lab "Careers" (WEB-BL-022).
 * UX reference: none yet; drawn for the owner's approval (CAREERS_UI_PLAN.md, "How to apply").
 */
import { useTranslations } from "next-intl";
import { SectionHead } from "@/components/domain/section-head";
import { cn } from "@/lib/cn";
import type { CareersItem } from "./careers-points";

type CareersStepsProps = {
  items: readonly CareersItem[];
  heading?: string | undefined;
  id?: string | undefined;
  className?: string;
};

function CareersSteps({ items, heading, id, className }: CareersStepsProps) {
  const translate = useTranslations("careers.steps");
  const TitleTag = heading ? "h3" : "h2";
  return (
    <div data-slot="careers-steps" className={className}>
      {heading ? <SectionHead title={heading} id={id} /> : null}
      <ol className="grid gap-6 md:grid-cols-2 md:gap-8 lg:grid-cols-3">
        {items.map((item, place) => (
          <li key={place} className="flex min-w-0 items-start gap-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-pill bg-primary text-title-sm text-on-primary">
              <span aria-hidden="true">{place + 1}</span>
              <span className="sr-only">{translate("step", { number: place + 1 })}</span>
            </span>
            <div className="min-w-0">
              {item.title ? (
                <TitleTag className="text-title text-primary [overflow-wrap:anywhere]">
                  {item.title}
                </TitleTag>
              ) : null}
              {item.text ? (
                <p
                  className={cn(
                    "text-body text-muted [overflow-wrap:anywhere]",
                    item.title ? "mt-1" : "",
                  )}
                >
                  {item.text}
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export { CareersSteps };
export type { CareersStepsProps };

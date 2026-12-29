/**
 * SiteCareersPreview: a small drawing of the public Careers page (the banner, "How we work", the open jobs heading and
 * "How to apply"), for the admin's Careers page content.
 * Purpose: shows, beside the boxes, how the page will read once the changes are saved (WEB-BL-022, ADR-273). Owner:
 *   design system. It is a picture, not the page: nothing in it can be clicked, and it is hidden from screen readers (the
 *   boxes beside it say the same things). The page works out what to draw with the same rules the public page uses: an
 *   empty box is left out, and so is a hidden section or one with nothing in it.
 * Props: eyebrow, headline, emphasis (the part of the headline to set in copper; it must appear in the headline,
 *   otherwise the headline is plain), text, buttonLabel, image ({ src, alt }; without it the teal arch panel is drawn),
 *   howWeWork ({ heading, points }), openJobsHeading, howToApply ({ heading, steps }), className. Every one is left out
 *   when missing.
 * Responsive: fills the preview column; long words wrap.
 * Accessibility: aria-hidden; the real page is read on the public site.
 * States: with and without each part; with a picture or the arch panel.
 * Dependencies: TitleWithEmphasis, cn. Tests: site-careers-parts.test.tsx; Design Lab "Careers" (WEB-BL-022).
 * UX reference: none drawn; follows the Hero preview of Site content (admin-cms screen).
 */
import { TitleWithEmphasis } from "@/components/ui/heading";
import { cn } from "@/lib/cn";

type SiteCareersPreviewItem = { title?: string | undefined; text?: string | undefined };

type SiteCareersPreviewProps = {
  eyebrow?: string | undefined;
  headline: string;
  emphasis?: string | undefined;
  text?: string | undefined;
  buttonLabel?: string | undefined;
  image?: { src: string; alt: string } | undefined;
  howWeWork?: { heading?: string | undefined; points: SiteCareersPreviewItem[] } | undefined;
  openJobsHeading?: string | undefined;
  howToApply?: { heading?: string | undefined; steps: SiteCareersPreviewItem[] } | undefined;
  className?: string;
};

function Section({
  heading,
  children,
}: {
  heading?: string | undefined;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2 border-t border-line pt-3">
      {heading ? (
        <p className="text-title-sm break-words text-primary [overflow-wrap:anywhere]">{heading}</p>
      ) : null}
      {children}
    </div>
  );
}

function SiteCareersPreview({
  eyebrow,
  headline,
  emphasis,
  text,
  buttonLabel,
  image,
  howWeWork,
  openJobsHeading,
  howToApply,
  className,
}: SiteCareersPreviewProps) {
  return (
    <div
      aria-hidden="true"
      data-slot="site-careers-preview"
      className={cn(
        "flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-canvas p-4",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-2">
        {eyebrow ? (
          <p className="text-overline text-cta-text [overflow-wrap:anywhere]">{eyebrow}</p>
        ) : null}
        <p className="text-h3 text-primary [overflow-wrap:anywhere]">
          <TitleWithEmphasis title={headline} emphasis={emphasis} />
        </p>
        {text ? <p className="text-small text-muted [overflow-wrap:anywhere]">{text}</p> : null}
        {buttonLabel ? (
          <span className="inline-flex w-fit max-w-full rounded-md bg-cta px-3 py-1 text-caption text-on-cta [overflow-wrap:anywhere]">
            {buttonLabel}
          </span>
        ) : null}
      </div>
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- a picture of any shape from the site's own storage, drawn small
        <img src={image.src} alt="" className="aspect-16/10 w-full rounded-md object-cover" />
      ) : (
        <span className="relative block aspect-16/10 w-full overflow-hidden rounded-md bg-primary">
          <span className="absolute inset-x-1/12 top-1/12 bottom-0 rounded-t-full bg-on-primary/10" />
          <span className="absolute inset-x-1/5 top-1/5 bottom-0 rounded-t-full border-2 border-b-0 border-on-primary/30" />
        </span>
      )}
      {howWeWork ? (
        <Section heading={howWeWork.heading}>
          <ul className="flex min-w-0 flex-col gap-1">
            {howWeWork.points.map((point, index) => (
              <li key={index} className="text-caption text-muted [overflow-wrap:anywhere]">
                {point.title ? <span className="font-bold text-ink">{point.title} </span> : null}
                {point.text}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {openJobsHeading ? (
        <Section heading={openJobsHeading}>
          <span className="block h-8 w-full rounded-sm border border-line bg-surface" />
        </Section>
      ) : null}
      {howToApply ? (
        <Section heading={howToApply.heading}>
          <ol className="flex min-w-0 flex-col gap-1">
            {howToApply.steps.map((step, index) => (
              <li key={index} className="text-caption text-muted [overflow-wrap:anywhere]">
                <span className="font-bold text-ink">
                  {index + 1}
                  {step.title ? `. ${step.title}` : ""}{" "}
                </span>
                {step.text}
              </li>
            ))}
          </ol>
        </Section>
      ) : null}
    </div>
  );
}

export { SiteCareersPreview };
export type { SiteCareersPreviewItem, SiteCareersPreviewProps };

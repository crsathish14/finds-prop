/**
 * CareersBanner: the top of the public Careers page.
 * Purpose: says who we are in a headline and a sentence, has the one button that scrolls to the open jobs, names the
 *   place the jobs are in, and shows a picture of the team, or the teal arch panel until the owner has one
 *   (WEB-BL-022, ADR-271). Owner: design system. It holds no state and fetches nothing: the page passes the words,
 *   already read from the site content, and the place, worked out from the open jobs.
 * Props: title (the page's h1), emphasis (the part of the title to set in italic copper; it must appear in the title,
 *   otherwise the title is plain), eyebrow (the small line above the title; left out when missing), text (the sentence
 *   under the title; left out when missing), action (label and href of the one button; left out when missing, as when
 *   no job is open), place (the place or places of the open jobs, already joined; left out when missing), image (src of
 *   a picture in the site's picture storage and alt, which may be empty for a decorative picture; without it the arch
 *   panel is drawn), titleAs ("h1" default; "h2" when the banner is shown inside another page, as in the Design Lab),
 *   id (the title's id, which names the section), className.
 * Responsive: one column on a phone, in the order eyebrow, title, text, button, place, picture; from 1024 px the words
 *   are on the left and the picture or panel fills the right half. The picture is cropped, never squeezed.
 * Accessibility: the title is the page's only level-1 heading and names the section. The button is a link named by its
 *   label. The place has a hidden label ("Jobs in:") and its pin is hidden from screen readers. The arches are
 *   decoration, drawn whole at any size (the curved tops are never cut off). A picture with no alt text is hidden from screen readers.
 * States: with and without each of the small line, the sentence, the button, the place and the picture; long words wrap.
 * Dependencies: Heading (TitleWithEmphasis), Button, Link, Icon, next/image, cn, next-intl.
 * Tests: careers-parts.test.tsx; Design Lab "Careers" (WEB-BL-022).
 * UX reference: none yet; drawn for the owner's approval (CAREERS_UI_PLAN.md, `/careers`, wide screen).
 */
import { ArrowDown, MapPin } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Heading, TitleWithEmphasis } from "@/components/ui/heading";
import { Icon } from "@/components/ui/icon";
import { Link } from "@/components/ui/link";
import { cn } from "@/lib/cn";

type CareersBannerProps = {
  title: string;
  emphasis?: string | undefined;
  eyebrow?: string | undefined;
  text?: string | undefined;
  action?: { label: string; href: string } | undefined;
  place?: string | undefined;
  image?: { src: string; alt: string } | undefined;
  titleAs?: "h1" | "h2" | undefined;
  id?: string | undefined;
  className?: string;
};

const TITLE_ID = "careers-banner-title";

/** The teal panel with three nested arches, shown until there is a real picture. A drawing, so it needs no file. */
function ArchPanel() {
  return (
    <div
      data-slot="careers-banner-panel"
      aria-hidden="true"
      className="relative h-full min-h-56 overflow-hidden bg-primary text-on-primary lg:min-h-96"
    >
      <svg
        viewBox="0 0 600 400"
        preserveAspectRatio="xMidYMax meet"
        className="pointer-events-none absolute inset-0 size-full"
      >
        <path
          d="M20 400V320a280 280 0 0 1 560 0v80ZM100 400V320a200 200 0 0 1 400 0v80Z"
          fill="currentColor"
          fillOpacity="0.06"
          fillRule="evenodd"
        />
        <path
          d="M60 400V320a240 240 0 0 1 480 0v80ZM100 400V320a200 200 0 0 1 400 0v80Z"
          fill="currentColor"
          fillOpacity="0.08"
          fillRule="evenodd"
        />
        <path
          d="M100 400V320a200 200 0 0 1 400 0v80"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.25"
          strokeWidth="2"
        />
      </svg>
    </div>
  );
}

function CareersBanner({
  title,
  emphasis,
  eyebrow,
  text,
  action,
  place,
  image,
  titleAs = "h1",
  id = TITLE_ID,
  className,
}: CareersBannerProps) {
  const translate = useTranslations("careers.banner");
  return (
    <section
      data-slot="careers-banner"
      aria-labelledby={id}
      className={cn(
        "grid overflow-hidden rounded-xl border border-line bg-surface lg:grid-cols-2",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col items-start gap-5 p-6 md:p-10 lg:justify-center lg:p-14">
        {eyebrow ? (
          <p className="text-small font-bold text-cta-text [overflow-wrap:anywhere]">{eyebrow}</p>
        ) : null}
        <Heading
          as={titleAs}
          size="display"
          id={id}
          className="text-balance [overflow-wrap:anywhere]"
        >
          <TitleWithEmphasis title={title} emphasis={emphasis} />
        </Heading>
        {text ? (
          <p className="max-w-xl text-body text-muted [overflow-wrap:anywhere]">{text}</p>
        ) : null}
        {action || place ? (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            {action ? (
              <Button
                asChild
                variant="accent"
                size="lg"
                className="h-auto min-h-(--size-btn-lg) py-2 text-center whitespace-normal [overflow-wrap:anywhere]"
              >
                <Link href={action.href} className="text-on-cta no-underline hover:text-on-cta">
                  {action.label}
                  <Icon icon={ArrowDown} />
                </Link>
              </Button>
            ) : null}
            {place ? (
              <p className="flex max-w-full min-w-0 items-center gap-2 text-small text-muted">
                <Icon icon={MapPin} size="sm" aria-hidden="true" />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="sr-only">{translate("placeLabel")} </span>
                  {place}
                </span>
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
      {image ? (
        <div data-slot="careers-banner-picture" className="relative min-h-56 lg:min-h-96">
          <Image
            src={image.src}
            alt={image.alt}
            fill
            priority
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="object-cover"
          />
        </div>
      ) : (
        <ArchPanel />
      )}
    </section>
  );
}

export { CareersBanner };
export type { CareersBannerProps };

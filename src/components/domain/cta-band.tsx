/**
 * CtaBand: the teal banner that invites a visitor to post a property, with a preview of their
 * listing.
 * Purpose: the last block of the homepage ("Your property could be listed here"). Owner: design
 *   system. It holds no state and fetches nothing: the page passes the words, already translated,
 *   and where the button leads.
 * Props: title, description (left out when missing), actionLabel, href, previewTitle and
 *   previewPlace (the two lines of the listing preview), previewBadge (the word on its badge), id
 *   (the title's id, so the section around the banner can be named by it), className.
 * Responsive: stacked on a phone (title, sentence, button, then the preview card at the bottom);
 *   from 768 px the preview card sits at the right. The card is tilted and its foot runs past the
 *   bottom edge, with the badge over its top right corner.
 * Accessibility: the title is a level 2 heading; the button is a link named by its label, with a
 *   white focus ring on the teal. The preview card is a drawing of a listing, not a listing, so
 *   screen readers skip it. White and pale teal text on the teal passes 4.5 : 1. The tilt does not
 *   move, so there is nothing to switch off for reduced motion.
 * States: button default, hover, focus, pressed.
 * Dependencies: Badge, Button, Link, Heading, Icon, cn.
 * Tests: section-blocks.test.tsx; Design Lab "Domain" (S4-T06).
 * UX reference: not the home screens' ink banner any more. The owner chose the "preview of their
 *   listing" design on 28 Dec 2026, then the tilted card with a drawn house and a "Live" badge
 *   (WEB-BL-020, ADR-039).
 */
import { CircleCheck, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Heading } from "@/components/ui/heading";
import { Icon } from "@/components/ui/icon";
import { Link } from "@/components/ui/link";
import { cn } from "@/lib/cn";

type CtaBandProps = {
  title: string;
  description?: string | undefined;
  actionLabel: string;
  href: string;
  previewTitle: string;
  previewPlace: string;
  previewBadge: string;
  id?: string | undefined;
  className?: string;
};

/** A house with two trees under a sun. A drawing, so the page needs no image file. */
function HouseDrawing() {
  return (
    <svg viewBox="0 0 156 96" className="block w-full rounded-md">
      <rect width="156" height="96" className="fill-cta-tint-2" />
      <circle cx="128" cy="22" r="10" className="fill-amber" />
      <rect y="78" width="156" height="18" className="fill-cta/25" />
      <rect x="42" y="44" width="62" height="36" className="fill-surface" />
      <path d="M36 46 73 18l37 28Z" className="fill-cta" />
      <rect x="66" y="58" width="14" height="22" className="fill-cta-hover" />
      <path d="M48 54h12v11H48ZM86 54h12v11H86Z" className="fill-cta/35" />
      <path d="M21 62h4v18h-4ZM128 66h3v14h-3Z" className="fill-cta-hover" />
      <circle cx="23" cy="58" r="13" className="fill-cta" />
      <circle cx="129.5" cy="64" r="9" className="fill-cta" />
    </svg>
  );
}

function CtaBand({
  title,
  description,
  actionLabel,
  href,
  previewTitle,
  previewPlace,
  previewBadge,
  id,
  className,
}: CtaBandProps) {
  return (
    <div
      data-slot="cta-band"
      className={cn(
        "flex flex-col gap-8 overflow-hidden rounded-xl bg-cta px-6 pt-8 text-on-cta",
        "md:flex-row md:justify-between md:gap-10 md:px-10 md:pt-6",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col items-start md:self-center md:pt-2 md:pb-8">
        <Heading as="h2" size="2" id={id} className="text-on-cta">
          {title}
        </Heading>
        {description ? <p className="mt-2 text-body text-cta-tint">{description}</p> : null}
        <Button
          asChild
          variant="secondary"
          className="mt-5 border-transparent hover:bg-cta-tint focus-visible:outline-on-cta"
        >
          <Link href={href} className="text-cta-text no-underline hover:text-cta-text">
            {actionLabel}
          </Link>
        </Button>
      </div>
      <div
        data-slot="cta-band-preview"
        aria-hidden="true"
        className="relative w-44 shrink-0 translate-y-3 -rotate-4 self-center md:mr-6 md:self-end"
      >
        <div className="rounded-lg bg-surface p-3 pb-6 text-ink">
          <HouseDrawing />
          <p className="mt-3 truncate text-small font-semibold">{previewTitle}</p>
          <p className="flex items-center gap-1 text-caption text-muted">
            <Icon icon={MapPin} className="size-3.5 shrink-0" />
            <span className="truncate">{previewPlace}</span>
          </p>
        </div>
        <Badge
          tone="outline"
          className="absolute -top-3 -right-4 rotate-8 border-2 border-cta text-cta-text"
        >
          <Icon icon={CircleCheck} />
          {previewBadge}
        </Badge>
      </div>
    </div>
  );
}

export { CtaBand };

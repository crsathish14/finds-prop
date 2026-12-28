/**
 * CtaBand: the teal banner that invites a visitor to post a property, with a preview of their
 * listing.
 * Purpose: the last block of the homepage ("Your property could be listed here"). Owner: design
 *   system. It holds no state and fetches nothing: the page passes the words, already translated,
 *   and where the button leads.
 * Props: title, description (left out when missing), actionLabel, href, previewTitle and
 *   previewPlace (the two lines of the listing preview), id (the title's id, so the section around
 *   the banner can be named by it), className.
 * Responsive: stacked on a phone (title, sentence, button, then the preview card at the bottom);
 *   from 768 px the preview card sits at the right. The card always stands on the bottom edge, as if
 *   the rest of it were below the banner.
 * Accessibility: the title is a level 2 heading; the button is a link named by its label, with a
 *   white focus ring on the teal. The preview card is a drawing of a listing, not a listing, so
 *   screen readers skip it. White and pale teal text on the teal passes 4.5 : 1.
 * States: button default, hover, focus, pressed.
 * Dependencies: Button, Link, Heading, Icon, cn.
 * Tests: section-blocks.test.tsx; Design Lab "Domain" (S4-T06).
 * UX reference: not the home screens' ink banner any more. The owner chose the "preview of their
 *   listing" design on 28 Dec 2026 (WEB-BL-020, ADR-039).
 */
import { ImagePlus } from "lucide-react";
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
  id?: string | undefined;
  className?: string;
};

function CtaBand({
  title,
  description,
  actionLabel,
  href,
  previewTitle,
  previewPlace,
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
        className="w-52 shrink-0 self-center rounded-t-lg bg-surface p-3 pb-5 text-ink md:self-end"
      >
        <div className="flex h-24 items-center justify-center rounded-md bg-cta-tint-2 text-cta-text">
          <Icon icon={ImagePlus} />
        </div>
        <p className="mt-3 truncate text-small font-semibold">{previewTitle}</p>
        <p className="truncate text-caption text-muted">{previewPlace}</p>
      </div>
    </div>
  );
}

export { CtaBand };

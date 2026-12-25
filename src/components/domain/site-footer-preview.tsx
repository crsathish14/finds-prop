/**
 * SiteFooterPreview: a small drawing of the public footer (the name, the about text, the contact lines, the link
 * groups and the bottom strip) for the admin's Footer page.
 * Purpose: shows, beside the boxes, how the footer will read once the changes are saved (S7-T10, FR-ADM-10). Owner:
 *   design system. It is a picture, not a footer: nothing in it can be clicked, and it is hidden from screen readers
 *   (the boxes beside it say the same things). The page works out what the footer will show with the same rules the
 *   public footer uses, and passes the result in.
 * Props: brandName, about (left out when empty), contacts (the lines as shown: address, phone, email), groups ({
 *   heading, labels }[], in order; a group with no labels is not drawn), social (the names of the networks that have
 *   an address, drawn as one line), legalLabels (Privacy, Terms and Refund policy, then the page links, as the public
 *   footer shows them; left out when none), gstin (the GST line), copyright, className.
 * Responsive: the brand lines on top, then the link groups side by side as columns (a heading over a vertical list,
 *   two across on a narrow card, three from 768 px), then the bottom strip, as the public footer does (ADR-269).
 * Accessibility: aria-hidden; the real footer is read in the public pages.
 * States: full, with only a copyright line.
 * Dependencies: Logo, cn. Tests: site-content-parts.test.tsx; Design Lab "Site content" (S7-T10).
 * UX reference: admin-cms screen (the footer preview card, the dark card).
 */
import { Logo } from "@/components/ui/logo";
import { cn } from "@/lib/cn";

type SiteFooterPreviewProps = {
  brandName: string;
  about?: string;
  contacts: readonly string[];
  groups: readonly { heading: string; labels: readonly string[] }[];
  social?: readonly string[];
  legalLabels?: readonly string[];
  gstin?: string;
  copyright: string;
  className?: string;
};

function PreviewGroup({
  heading,
  labels,
}: {
  heading: string | undefined;
  labels: readonly string[];
}) {
  if (labels.length === 0) return null;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {heading ? <p className="text-small font-semibold text-on-dark">{heading}</p> : null}
      {labels.map((label, index) => (
        <p key={`${index}-${label}`} className="text-small break-words text-on-dark/90">
          {label}
        </p>
      ))}
    </div>
  );
}

function SiteFooterPreview({
  brandName,
  about,
  contacts,
  groups,
  social = [],
  legalLabels = [],
  gstin,
  copyright,
  className,
}: SiteFooterPreviewProps) {
  return (
    <div
      aria-hidden="true"
      data-slot="site-footer-preview"
      className={cn("on-dark flex flex-col gap-3 rounded-xl bg-dark p-4 text-on-dark", className)}
    >
      <Logo name={brandName} tone="on-dark" />
      {about ? <p className="text-small whitespace-pre-line text-on-dark-muted">{about}</p> : null}
      {contacts.length > 0 ? (
        <ul className="flex flex-col gap-1 text-small text-on-dark/90">
          {contacts.map((line, index) => (
            <li key={`${index}-${line}`} className="break-words">
              {line}
            </li>
          ))}
        </ul>
      ) : null}
      {social.length > 0 ? (
        <p data-slot="site-footer-preview-social" className="text-small text-on-dark/90">
          {social.join(" · ")}
        </p>
      ) : null}
      {groups.some((group) => group.labels.length > 0) ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-3">
          {groups.map((group, index) => (
            <PreviewGroup
              key={`${index}-${group.heading}`}
              heading={group.heading}
              labels={group.labels}
            />
          ))}
        </div>
      ) : null}
      <div className="flex flex-col gap-1 border-t border-dark-line pt-3 text-caption text-on-dark-muted">
        {legalLabels.length > 0 ? <p>{legalLabels.join(" · ")}</p> : null}
        <p>{copyright}</p>
        {gstin ? <p>{gstin}</p> : null}
      </div>
    </div>
  );
}

export { SiteFooterPreview };
export type { SiteFooterPreviewProps };

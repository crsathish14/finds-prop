/**
 * SiteFooterPreview: a small drawing of the public footer (the name, the about text, the contact lines, the link
 * groups and the bottom strip) for the admin's Footer page.
 * Purpose: shows, beside the boxes, how the footer will read once the changes are saved (S7-T10, FR-ADM-10). Owner:
 *   design system. It is a picture, not a footer: nothing in it can be clicked, and it is hidden from screen readers
 *   (the boxes beside it say the same things). The page works out what the footer will show with the same rules the
 *   public footer uses, and passes the result in.
 * Props: brandName, about (left out when empty), contacts (the lines as shown: address, phone, email), links and
 *   companyLinks (the labels of the first two groups, in order; a drawn heading names each), headings ({ links,
 *   companyLinks }, the group headings; none drawn when left out), legalLabels (Privacy, Terms and Refund
 *   policy, as the public footer shows them; left out when none), gstin (the GST line), copyright, className.
 * Responsive: one column; long lines wrap. Links are drawn in a row with pipes between them, as the public footer does
 *   on wide screens (ADR-261).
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
  links: readonly string[];
  companyLinks?: readonly string[];
  headings?: { links: string; companyLinks: string };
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
    <div className="flex flex-col gap-1">
      {heading ? <p className="text-small font-semibold text-on-dark">{heading}</p> : null}
      <p className="text-small text-on-dark/90">{labels.join(" | ")}</p>
    </div>
  );
}

function SiteFooterPreview({
  brandName,
  about,
  contacts,
  links,
  companyLinks = [],
  headings,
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
      <PreviewGroup heading={headings?.links} labels={links} />
      <PreviewGroup heading={headings?.companyLinks} labels={companyLinks} />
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

/**
 * SiteFooter: the compact dark footer: brand, about text, contact lines, link groups and the bottom strip.
 * Purpose: the one footer for every public page (ADR-261, the Magicbricks-style layout the owner approved on 23 Dec
 *   2026). Owner: design system. Its content is managed in the admin footer settings, so the caller passes everything in.
 * Props: logo (a Link around Logo with tone "on-dark"), about (the short description; folds with "Read more"), groups
 *   ({ heading, links: { label, href, external? }[] }[]), contacts ({ icon, text, href? }[], the address, phone and
 *   email lines), contactHeading (a small heading over the contact lines, phones only), disclaimer (plain text the super
 *   admin writes; none when empty), legal ({ copyright, note, links }; note is the GST number line and is always shown; links are Privacy, Terms and
 *   Refund policy followed by the admin's page links),
 *   words ({ readMore, readLess, seeMore, seeLess }, already translated), social ({ links: { network, href, label }[],
 *   label, newTabLabel }, already translated; icons under the about text, nothing drawn without links), navLabel (required, already-translated, names
 *   the link groups), className.
 * Type sizes: group headings 16 px semi-bold, links 14 px, disclaimer and copyright 12.5 px.
 * Link groups: each group is a column, a heading over a vertical list of links (no pipes), two columns of links on
 *   phones. A group with more than 8 links folds to its first 8 behind "See more"; folded links stay in the HTML
 *   (hidden with CSS only).
 * Responsive: one column on phones; from 1024 px the brand column (about 1.6 parts) on the left and the groups as
 *   columns on the right (2 across on phones, 3 from 768 px, 4 from 1024 px, more groups wrap to a second row). The
 *   footer sits directly under the search link block on the same dark surface (ADR-269).
 * Accessibility: a contentinfo landmark; the link groups are in a labelled nav; every link and button is 44 px tall,
 *   except that links are 28 px tall from 768 px on devices with a precise pointer.
 * States: default, hover, focus (the focus ring switches to the light copper on dark surfaces), folded, open.
 * Dependencies: Container, Link, FoldedText, FoldedList, SocialLinks, cn. Tests: layout.test.tsx; Design Lab "Navigation" (S2-T07).
 * UX reference: ds-navigation, footer (c-nav.css .ftr); the approved changes are recorded in ADR-261 and ADR-269.
 */
import type { ReactNode } from "react";
import { Link } from "@/components/ui/link";
import { cn } from "@/lib/cn";
import { Container } from "./container";
import { FoldedList, FoldedText } from "./site-footer-fold.client";
import { SocialLinks, type SocialLinkItem } from "./site-footer-social";

type FooterLink = { label: string; href: string; external?: boolean; newTabLabel?: string };
type FooterGroup = { heading: string; links: FooterLink[] };
type FooterContact = { icon: ReactNode; text: string; href?: string };
type FooterWords = { readMore: string; readLess: string; seeMore: string; seeLess: string };

type SiteFooterProps = {
  logo: ReactNode;
  about?: string;
  navLabel: string;
  groups: FooterGroup[];
  contacts?: FooterContact[];
  contactHeading?: string;
  disclaimer?: string;
  legal: { copyright: string; note: string; links?: FooterLink[] };
  words: FooterWords;
  social?: { links: SocialLinkItem[]; label: string; newTabLabel: string };
  className?: string;
};

/** A group with more links than this folds to this many behind "See more". */
const VISIBLE_LINKS = 8;

const LINK_STYLES =
  "inline-flex min-h-11 items-center text-small font-normal text-on-dark/90 no-underline hover:text-on-dark hover:underline hover:underline-offset-4 md:pointer-fine:min-h-7";

/** Two columns of links on phones; one vertical list from 768 px. */
const GROUP_LIST_STYLES = "grid grid-cols-2 gap-x-4 md:grid-cols-1";

function FooterLinkItem({ link, className }: { link: FooterLink; className?: string }) {
  const styles = cn(LINK_STYLES, className);
  return link.external && link.newTabLabel ? (
    <Link href={link.href} external newTabLabel={link.newTabLabel} className={styles}>
      {link.label}
    </Link>
  ) : (
    <Link href={link.href} className={styles}>
      {link.label}
    </Link>
  );
}

function SiteFooter({
  logo,
  about,
  navLabel,
  groups,
  contacts = [],
  contactHeading,
  disclaimer,
  legal,
  words,
  social,
  className,
}: SiteFooterProps) {
  return (
    <footer data-slot="site-footer" className={cn("on-dark bg-dark text-on-dark", className)}>
      <Container className="pt-6 pb-3 md:pt-8 md:pb-4">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,4.4fr)] lg:gap-10">
          <div>
            {logo}
            {about ? (
              <div className="mt-3 max-w-[48ch]">
                <FoldedText
                  text={about}
                  readMoreLabel={words.readMore}
                  readLessLabel={words.readLess}
                  className="text-small text-on-dark-muted"
                />
              </div>
            ) : null}
            {social && social.links.length > 0 ? (
              <SocialLinks
                links={social.links}
                navLabel={social.label}
                newTabLabel={social.newTabLabel}
                className="mt-3 -ml-3"
              />
            ) : null}
            {contacts.length > 0 ? (
              <div className="mt-3 border-t border-dark-line pt-3 md:border-t-0 md:pt-0">
                {contactHeading ? (
                  <h2 className="mb-2 text-body font-semibold text-on-dark md:hidden">
                    {contactHeading}
                  </h2>
                ) : null}
                <ul>
                  {contacts.map((contact) => (
                    <li
                      key={contact.text}
                      className="flex items-start gap-3 py-2 text-small text-on-dark/90"
                    >
                      <span className="mt-1 shrink-0 text-on-dark-accent [&_svg]:size-5">
                        {contact.icon}
                      </span>
                      {contact.href ? (
                        <Link
                          href={contact.href}
                          className="inline-flex min-h-6 items-center text-on-dark/90 no-underline hover:underline"
                        >
                          {contact.text}
                        </Link>
                      ) : (
                        contact.text
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
          {groups.length > 0 ? (
            <nav
              aria-label={navLabel}
              className="grid grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-3 lg:grid-cols-4"
            >
              {groups.map((group) => (
                <div key={group.heading}>
                  <h2 className="mb-1 text-body font-semibold text-on-dark md:mb-2">
                    {group.heading}
                  </h2>
                  <FoldedList
                    items={group.links.map((link) => ({
                      key: `${link.href}|${link.label}`,
                      node: <FooterLinkItem link={link} />,
                    }))}
                    visibleCount={VISIBLE_LINKS}
                    seeMoreLabel={words.seeMore}
                    seeLessLabel={words.seeLess}
                    listClassName={GROUP_LIST_STYLES}
                  />
                </div>
              ))}
            </nav>
          ) : (
            // No link groups (the content team removed them all): an empty cell keeps the left side in its place.
            <div className="hidden lg:block" />
          )}
        </div>
        <div className="mt-5 border-t border-dark-line pt-2 md:mt-6">
          {legal.links && legal.links.length > 0 ? (
            <ul className="flex flex-wrap gap-x-6">
              {legal.links.map((link) => (
                <li key={`${link.href}|${link.label}`}>
                  <FooterLinkItem link={link} />
                </li>
              ))}
            </ul>
          ) : null}
          {disclaimer ? (
            <p
              data-slot="site-footer-disclaimer"
              className="mt-1 text-caption whitespace-pre-line text-on-dark-muted"
            >
              {disclaimer}
            </p>
          ) : null}
          <div className="mt-2 flex flex-wrap justify-between gap-x-6 gap-y-1 text-caption text-on-dark-muted">
            <p>{legal.copyright}</p>
            <p data-slot="site-footer-note">{legal.note}</p>
          </div>
        </div>
      </Container>
    </footer>
  );
}

export { SiteFooter };
export type { FooterContact, FooterGroup, FooterLink, FooterWords };

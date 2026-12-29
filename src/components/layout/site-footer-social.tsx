/**
 * SocialIcon and SocialLinks: the footer's row of social network icons.
 * Purpose: our own small one-colour drawings of Facebook, X, LinkedIn, YouTube, Instagram and WhatsApp, so the footer
 *   needs no icon package and no brand colours (ADR-267). Owner: design system. Each drawing uses `currentColor`, so
 *   the link's text colour paints it (light on the dark footer, copper on hover).
 * Props: SocialIcon: network (one of the six names), className. SocialLinks: links ({ network, href, label }[]; the
 *   label is the spoken name, already translated, e.g. "Find Prop on Facebook"), newTabLabel (already translated),
 *   navLabel (already translated; names the list), className.
 * Responsive: icons are 20 px inside a 44 px square target, wrapping onto a second line on a narrow screen.
 * Accessibility: the drawings are hidden from screen readers; each link is named by its label (plus the new-tab
 *   notice); a list of links with no links draws nothing.
 * States: default, hover, focus (the focus ring of the dark surface).
 * Dependencies: Link, cn. Tests: layout.test.tsx; Design Lab "Navigation" (footer).
 * UX reference: ADR-267 (the approved footer plan, 23 Dec 2026).
 */
import type { ReactNode } from "react";
import { Link } from "@/components/ui/link";
import { cn } from "@/lib/cn";

type SocialNetwork = "facebook" | "twitter" | "linkedin" | "youtube" | "instagram" | "whatsapp";

type SocialLinkItem = { network: SocialNetwork; href: string; label: string };

const FILLED = "fill-current";
const OUTLINED = "fill-none stroke-current";

/** One drawing per network on a 24 by 24 grid. */
const DRAWINGS: Record<SocialNetwork, { className: string; shapes: ReactNode }> = {
  facebook: {
    className: FILLED,
    shapes: (
      <path d="M14 8.5V6.9c0-.7.2-1.1 1.2-1.1H17V3h-2.5C11.9 3 11 4.6 11 6.5v2H9v3h2V21h3v-9.5h2.4l.4-3H14z" />
    ),
  },
  twitter: {
    className: FILLED,
    shapes: (
      <path
        fillRule="evenodd"
        d="M4 4l6.8 9.2L4.2 20h1.9l5.6-5.9L16 20h4l-7.1-9.6L19.5 4h-1.9l-5.1 5.4L8.5 4H4zm3.1 1.4h1.1l8.7 13.2h-1.1L7.1 5.4z"
      />
    ),
  },
  linkedin: {
    className: FILLED,
    shapes: (
      <path d="M4 9h3.5v11H4V9zm1.8-5.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM10 9h3.3v1.5c.5-.9 1.6-1.7 3.3-1.7 3.5 0 4.2 2.3 4.2 5.3V20h-3.5v-5.2c0-1.2 0-2.8-1.7-2.8-1.7 0-2 1.3-2 2.7V20H10V9z" />
    ),
  },
  youtube: {
    className: FILLED,
    shapes: (
      <path
        fillRule="evenodd"
        d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.3 5 12 5 12 5s-6.3 0-7.8.4a2.5 2.5 0 0 0-1.8 1.8C2 8.7 2 12 2 12s0 3.3.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.7 19 12 19 12 19s6.3 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8C22 15.3 22 12 22 12s0-3.3-.4-4.8zM10 15V9l5.2 3L10 15z"
      />
    ),
  },
  instagram: {
    className: OUTLINED,
    shapes: (
      <>
        <rect x="3.5" y="3.5" width="17" height="17" rx="5" strokeWidth="2" />
        <circle cx="12" cy="12" r="4" strokeWidth="2" />
        <circle cx="17.2" cy="6.8" r="1" className="fill-current stroke-none" />
      </>
    ),
  },
  whatsapp: {
    className: OUTLINED,
    shapes: (
      <>
        <path
          d="M12 3.5a8.5 8.5 0 0 0-7.3 12.8L3.5 20.5l4.3-1.1A8.5 8.5 0 1 0 12 3.5z"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M9 8.5c.3 2.8 2.7 5.2 5.5 5.5l1.1-1.3-1.8-.9-.8.7c-.9-.4-1.8-1.3-2.2-2.2l.7-.8-.9-1.8L9 8.5z"
          className="fill-current stroke-none"
        />
      </>
    ),
  },
};

function SocialIcon({ network, className }: { network: SocialNetwork; className?: string }) {
  const drawing = DRAWINGS[network];
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      data-network={network}
      className={cn("size-5 shrink-0", drawing.className, className)}
    >
      {drawing.shapes}
    </svg>
  );
}

type SocialLinksProps = {
  links: SocialLinkItem[];
  newTabLabel: string;
  navLabel: string;
  className?: string;
};

function SocialLinks({ links, newTabLabel, navLabel, className }: SocialLinksProps) {
  if (links.length === 0) return null;
  return (
    <ul
      aria-label={navLabel}
      data-slot="site-footer-social"
      className={cn("flex flex-wrap gap-x-1", className)}
    >
      {links.map((link) => (
        <li key={link.network}>
          <Link
            href={link.href}
            external
            newTabLabel={newTabLabel}
            aria-label={`${link.label} ${newTabLabel}`}
            className="inline-flex size-11 items-center justify-center text-on-dark/90 no-underline hover:text-on-dark-accent"
          >
            <SocialIcon network={link.network} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export { SocialIcon, SocialLinks };
export type { SocialLinkItem, SocialNetwork };

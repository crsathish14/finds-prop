/**
 * ChatContextStrip: the "Asking about" strip above the AI chat's message box.
 * Purpose: shows which home, project or set of compared homes the visitor came to ask about (from
 *   "Ask about this home", "Ask about this project" or "Ask about these homes"), so "this home" in
 *   the chat is never unclear. Owner: design system. It holds no state and fetches nothing: the chat
 *   page passes what the public card already shows, and the chat island removes the strip when ✕ runs.
 * Props: item, one of { kind "home", home (href, title, locality, city, rupees, listingType, cover:
 *   the PropertyCardData shape) } | { kind "project", project (href, name, developerName, priceRupees,
 *   priceType, cover: the ProjectCardData shape) } | { kind "compare", compare (href of the comparison,
 *   homes: 2 or 3 of { title, cover }) }; onRemove (called when ✕ is pressed); className.
 *   Home: photo, title, "locality, city" and the price (a rent price with "/mo", from listingType).
 *   Project: photo, name, developer and the price with what it means, as the project card shows it.
 *   Compare: "3 homes" with up to three small overlapping photos. Missing facts are left out.
 * Responsive: one row at every width, as wide as the message box under it: a 3 rem photo (the
 *   compare photos overlap), the text, and ✕ at the right. The title is cut to one line, and so is
 *   the line under it, where the price always stays whole and the place gives way.
 * Accessibility: a group named "Asking about" (the visible label). The whole strip is one link back to
 *   the item's page: the title link is stretched over the strip and a focus ring is drawn around the
 *   strip when it has focus. ✕ is a separate 44 px button above the link, named for what it removes
 *   ("Stop asking about this home"). The photos only decorate (the title says what they show), so
 *   they have empty alt text.
 * States: default, hover (a stronger border), focus (the strip, or ✕), photo missing or failed
 *   (the illustrated tile), long title (cut with an ellipsis).
 * Dependencies: CardCover, IconButton, Icon, Link, format helpers, projectPriceText, next-intl, cva.
 * Tests: chat-context-strip.test.tsx; Design Lab "AI chat" board, "Asking about strip".
 * UX reference: none drawn; the owner chose the strip on 12 Dec 2026 (ASK_ABOUT_PREFILL_PLAN.md), its
 *   parts follow the compact property card and the composer (addendum batch 4).
 */
import { cva } from "class-variance-authority";
import { X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Icon } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { Link } from "@/components/ui/link";
import { cn } from "@/lib/cn";
import { formatPrice, formatRent, type Translate } from "@/lib/format";
import { projectPriceText, type ProjectCardData } from "./project-card";
import { CardCover } from "./property-card-controls.client";
import type { PropertyCardData } from "./property-card";

type ChatContextHome = Pick<
  PropertyCardData,
  "href" | "title" | "locality" | "city" | "rupees" | "listingType" | "cover"
>;
type ChatContextProject = Pick<
  ProjectCardData,
  "href" | "name" | "developerName" | "priceRupees" | "priceType" | "cover"
>;
type ChatContextCompare = {
  /** The comparison page for these homes. */
  href: string;
  /** The compared homes, 2 or 3; only the first three photos are drawn. */
  homes: readonly Pick<PropertyCardData, "title" | "cover">[];
};

type ChatContextItem =
  | { kind: "home"; home: ChatContextHome }
  | { kind: "project"; project: ChatContextProject }
  | { kind: "compare"; compare: ChatContextCompare };

type ChatContextStripProps = {
  item: ChatContextItem;
  onRemove: () => void;
  className?: string;
};

const REMOVE_KEYS = {
  home: "ai.context.remove.home",
  project: "ai.context.remove.project",
  compare: "ai.context.remove.compare",
} as const satisfies Record<ChatContextItem["kind"], string>;

/** The photo is a fixed 3 rem square (48 px); a compare photo is 2.5 rem (40 px). */
const PHOTO_SIZES = { single: "48px", stacked: "40px" } as const;

// The illustrated tile's drawing is made for a card; here it is shrunk to sit whole inside the small square.
const photoStyles = cva("relative shrink-0 overflow-hidden rounded-lg bg-canvas-sunken", {
  variants: {
    stacked: {
      false: "size-12 [&_[data-slot=card-cover-fallback]_svg]:size-8",
      // The compare photos overlap by 1 rem, each with an outline of the strip's surface so their edges stay clear.
      true: "size-10 outline-2 outline-surface not-first:-ml-4 [&_[data-slot=card-cover-fallback]_svg]:size-6",
    },
  },
  defaultVariants: { stacked: false },
});

type StripText = { title: string; href: string; details: { text: string; keep?: boolean }[] };

function stripText(item: ChatContextItem, translate: Translate, locale: string): StripText {
  if (item.kind === "home") {
    const { home } = item;
    const place = home.city
      ? translate("domain.propertyCard.location", { locality: home.locality, city: home.city })
      : home.locality;
    const price =
      home.listingType === "rent"
        ? formatRent(translate, locale, home.rupees)
        : formatPrice(translate, locale, home.rupees);
    return {
      title: home.title,
      href: home.href,
      details: [{ text: place }, { text: price, keep: true }],
    };
  }
  if (item.kind === "project") {
    const { project } = item;
    const price = projectPriceText(translate, locale, project);
    return {
      title: project.name,
      href: project.href,
      details: [
        ...(project.developerName ? [{ text: project.developerName }] : []),
        ...(price ? [{ text: price, keep: true }] : []),
      ],
    };
  }
  return {
    title: translate("ai.context.homes", { count: item.compare.homes.length }),
    href: item.compare.href,
    details: [],
  };
}

function ChatContextStrip({ item, onRemove, className }: ChatContextStripProps) {
  const translate = useTranslations() as unknown as Translate;
  const locale = useLocale();
  const { title, href, details } = stripText(item, translate, locale);
  const photos: { key: string; src: string | undefined }[] =
    item.kind === "compare"
      ? item.compare.homes
          .slice(0, 3)
          .map((home, position) => ({ key: `${position}-${home.title}`, src: home.cover?.src }))
      : [
          {
            key: href,
            src: item.kind === "home" ? item.home.cover?.src : item.project.cover?.src,
          },
        ];
  const stacked = item.kind === "compare";

  return (
    <div
      role="group"
      aria-label={translate("ai.context.label")}
      data-slot="chat-context-strip"
      data-kind={item.kind}
      className={cn(
        "relative flex min-w-0 items-center gap-3 rounded-xl border border-line bg-surface p-1",
        "transition-[box-shadow,border-color] duration-(--dur) hover:border-line-strong",
        "has-[a[data-stretched]:focus-visible]:outline-(length:--focus-w) has-[a[data-stretched]:focus-visible]:outline-offset-(--focus-offset) has-[a[data-stretched]:focus-visible]:outline-focus",
        className,
      )}
    >
      <div className="flex shrink-0 items-center" data-slot="chat-context-photos">
        {photos.map((photo) => (
          <div key={photo.key} className={photoStyles({ stacked })}>
            <CardCover
              src={photo.src}
              alt=""
              sizes={stacked ? PHOTO_SIZES.stacked : PHOTO_SIZES.single}
            />
          </div>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-caption font-semibold text-muted">{translate("ai.context.label")}</p>
        <Link
          href={href}
          data-stretched=""
          data-slot="chat-context-title"
          className="block truncate rounded-xs text-small font-bold text-ink no-underline outline-none after:absolute after:inset-0 after:z-10 after:content-['']"
        >
          {title}
        </Link>
        {details.length > 0 ? (
          <ul className="flex min-w-0 gap-x-1 text-caption whitespace-nowrap text-muted [&>li+li]:before:mr-1 [&>li+li]:before:content-['·']">
            {details.map((detail) => (
              <li
                key={detail.text}
                className={detail.keep ? "shrink-0 font-semibold text-ink" : "min-w-0 truncate"}
              >
                {detail.text}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <IconButton
        aria-label={translate(REMOVE_KEYS[item.kind])}
        data-slot="chat-context-remove"
        onClick={onRemove}
        className="relative z-20"
      >
        <Icon icon={X} />
      </IconButton>
    </div>
  );
}

export { ChatContextStrip };
export type { ChatContextCompare, ChatContextHome, ChatContextItem, ChatContextProject };

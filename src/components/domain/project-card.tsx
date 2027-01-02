/**
 * ProjectCard: one new-build project in a grid.
 * Purpose: the card for the Projects page and the homepage's featured projects. Owner: design
 *   system. It holds no state and fetches nothing: the page passes the project's facts, already
 *   read from the database.
 * Props: project (href, name, developerName, developerHref (the developer's own page; the grid card's developer name links to it), locality, city, priceRupees, priceType ("per_sqft" |
 *   "basic" | "all_inclusive" | "rent_per_month" | "rent_per_sqft_month": what the price means),
 *   offerType ("sale" | "rent", a commercial project), resale (a "Resale" badge, ADR-275), bedrooms (the BHK sizes on offer, such as
 *   [2, 3]), status "new_launch" | "under_construction" | "ready_to_move", featured, prime (the
 *   admin's Prime amounts, worked out by the page, ADR-208), cover { src,
 *   alt }), layout ("grid" default | "list" | "compact" | "mini"), save (the heart, a SaveButton from
 *   property-card-controls.client.tsx given by the page, ADR-227; none is drawn without it), sizes (next/image `sizes` for this card's column),
 *   priority (first cards on the page), className. Missing facts are left out, never shown blank or as zero. The one price is shown with
 *   what it means ("₹8,500 per sq ft"); a price with no known type is shown alone.
 * Responsive: a column of picture over text at every width; the grid around it sets the columns.
 *   The list layout (the results page's list view, ADR-277) puts the picture beside the text when the
 *   card's own box is wide enough, as PropertyCard's list layout does.
 *   The compact layout (the AI chat's cards page, ADR-220) is one row about 5.5 rem tall: a 5 rem
 *   square picture, the price, the name, the BHK sizes and the locality, and one badge (Prime, else
 *   Resale, else the status, else For sale or For rent). It leaves out the developer's name and the city.
 *   The mini layout (the AI chat's cards page on a phone or tablet, two to a row) is a small card: a 3:2 picture with
 *   the badge, then the price, the name on one line, the BHK sizes and the locality.
 * Blue tick: a featured (paid) project shows a blue tick (BlueTick, below) at the bottom right of the
 *   picture, named "Verified" for a screen reader and as hover text; there is no Featured badge. In
 *   the mini layout it sits opposite the badge, which is at the bottom left. The compact picture is
 *   only 5 rem square and its badge can run across the bottom, so there the tick sits at the top right
 *   (the heart is beside that picture, not on it).
 * Accessibility: the whole card is one link target: the project name link is stretched over the
 *   card; the heart is a real button above it, in the top right corner of the picture (in the compact layout, of the card). A keyboard ring is drawn around the card when that link has focus. The picture has the
 *   project's alt text. The place is "locality, city", or the locality alone when no city is given.
 * States: default, hover (shadow and a stronger border), focus, picture missing or failed
 *   (illustrated tile), compact, loading (ProjectCardSkeleton, also compact).
 * Dependencies: Badge, Icon, Link, Skeleton, CardCover, format helpers, next-intl.
 * Tests: project-card.test.tsx; Design Lab "Domain" (S4-T01).
 * UX reference: projects screen, project card and its loading state (c-cards.css .jcard).
 */
import { BadgeCheck, MapPin } from "lucide-react";
import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { Link } from "@/components/ui/link";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { formatPrice, type Translate } from "@/lib/format";
import { CardCover } from "./property-card-controls.client";

type ProjectStatus = "new_launch" | "under_construction" | "ready_to_move";
type ProjectPriceType =
  "per_sqft" | "basic" | "all_inclusive" | "rent_per_month" | "rent_per_sqft_month";

type ProjectCardData = {
  href: string;
  name: string;
  developerName?: string | undefined;
  /** The developer's own page; when given, the developer's name on the grid card is a link to it. */
  developerHref?: string | undefined;
  locality: string;
  /** Leave empty when the project has no city of its own: the card then shows the locality alone. */
  city: string;
  /** The one price in whole rupees; none when the developer gave none. */
  priceRupees?: number | null | undefined;
  priceType?: ProjectPriceType | null | undefined;
  offerType?: "sale" | "rent" | null | undefined;
  /** A project for sale that is a resale (ADR-275). */
  resale?: boolean | undefined;
  /** The BHK sizes on offer, such as [2, 3]. Order and repeats do not matter. */
  bedrooms?: readonly number[] | null | undefined;
  status?: ProjectStatus | null | undefined;
  featured?: boolean | undefined;
  /** Prime under the admin's current amounts (ADR-208); the page works it out. */
  prime?: boolean | undefined;
  cover?: { src: string; alt: string } | null | undefined;
};

type ProjectCardLayout = "grid" | "list" | "compact" | "mini";

type ProjectCardProps = {
  project: ProjectCardData;
  layout?: ProjectCardLayout;
  /** The heart (ADR-227), given by the page; the card draws none without it. */
  save?: ReactNode;
  sizes?: string;
  priority?: boolean;
  className?: string;
};

/**
 * BlueTick: the mark of a featured (paid) project, drawn over the bottom right of a picture.
 * Blue is the verified colour (the blue chart token) on a white ring so it reads on a dark photo. The word "Verified" is its
 * accessible name and its hover text; it is not a link, and the card link stays under it.
 */
function BlueTick({ size = "md", className }: { size?: "sm" | "md"; className?: string }) {
  const translate = useTranslations() as unknown as Translate;
  const label = translate("domain.projectCard.verified");
  return (
    <span
      data-slot="blue-tick"
      title={label}
      className={cn(
        "pointer-events-auto relative z-20 inline-grid place-items-center rounded-pill bg-surface p-1 shadow-pop",
        className,
      )}
    >
      <Icon icon={BadgeCheck} size={size} label={label} className="fill-verified text-surface" />
    </span>
  );
}

const STATUS_KEYS = {
  new_launch: "domain.projectCard.status.newLaunch",
  under_construction: "domain.projectCard.status.underConstruction",
  ready_to_move: "domain.projectCard.status.readyToMove",
} as const;

const PRICE_TYPE_KEYS = {
  per_sqft: "domain.projectCard.priceType.perSqft",
  basic: "domain.projectCard.priceType.basic",
  all_inclusive: "domain.projectCard.priceType.allInclusive",
  rent_per_month: "domain.projectCard.priceType.rentPerMonth",
  rent_per_sqft_month: "domain.projectCard.priceType.rentPerSqftMonth",
} as const satisfies Record<ProjectPriceType, string>;

const OFFER_KEYS = {
  sale: "domain.projectCard.offer.sale",
  rent: "domain.projectCard.offer.rent",
} as const;

/**
 * A project's one price with what it means ("₹8,500 per sq ft"), the price alone when its type is not
 * known, or null when the developer gave none. Shared with the AI chat's "Asking about" strip, so the
 * two never show a project's price differently.
 */
function projectPriceText(
  translate: Translate,
  locale: string,
  project: Pick<ProjectCardData, "priceRupees" | "priceType">,
): string | null {
  if (!project.priceRupees) return null;
  const amount = formatPrice(translate, locale, project.priceRupees);
  return project.priceType
    ? translate(PRICE_TYPE_KEYS[project.priceType], { price: amount })
    : amount;
}

const DEFAULT_SIZES = "(min-width: 1100px) 33vw, (min-width: 640px) 50vw, 100vw";
/** The compact card's picture is a fixed 5 rem square (80 px), whatever the screen. */
const COMPACT_SIZES = "80px";
/** The mini card is half the screen wide on a phone, and at most a column of the cards page on a tablet. */
const MINI_SIZES = "(min-width: 768px) 25vw, 50vw";

function ProjectCard({
  project,
  layout = "grid",
  sizes = DEFAULT_SIZES,
  priority = false,
  className,
  save,
}: ProjectCardProps) {
  const translate = useTranslations() as unknown as Translate;
  const locale = useLocale();
  const sizesOnOffer = [...new Set(project.bedrooms ?? [])].filter((size) => size > 0);
  sizesOnOffer.sort((smaller, larger) => smaller - larger);

  const price = projectPriceText(translate, locale, project);

  if (layout === "compact" || layout === "mini") {
    // One badge: the strongest of Prime, Resale, the status and For sale or For rent. The blue tick is separate.
    const badge = project.prime ? (
      <Badge tone="prime" className="h-5 px-2">
        {translate("domain.projectCard.prime")}
      </Badge>
    ) : project.resale ? (
      <Badge tone="outline" className="h-5 px-2">
        {translate("domain.projectCard.resale")}
      </Badge>
    ) : project.status ? (
      <Badge tone="outline" className="h-5 px-2">
        {translate(STATUS_KEYS[project.status])}
      </Badge>
    ) : project.offerType ? (
      <Badge tone="outline" className="h-5 px-2">
        {translate(OFFER_KEYS[project.offerType])}
      </Badge>
    ) : null;
    if (layout === "mini") {
      return (
        <article
          data-slot="project-card"
          data-layout="mini"
          className={cn(
            "group/project group/card relative flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface",
            "transition-[box-shadow,border-color] duration-(--dur) hover:border-line-strong hover:shadow-hover",
            "has-[a[data-stretched]:focus-visible]:outline-3 has-[a[data-stretched]:focus-visible]:outline-offset-3 has-[a[data-stretched]:focus-visible]:outline-primary",
            className,
          )}
        >
          <div className="relative aspect-3/2 shrink-0 overflow-hidden bg-canvas-sunken">
            <CardCover
              src={project.cover?.src}
              alt={project.cover?.alt}
              sizes={MINI_SIZES}
              priority={priority}
            />
            {badge ? (
              <div className="pointer-events-none absolute bottom-1 left-1 z-10">{badge}</div>
            ) : null}
            {project.featured ? <BlueTick size="sm" className="absolute right-1 bottom-1" /> : null}
            {save}
          </div>
          <div className="flex min-w-0 flex-1 flex-col px-2 pt-2 pb-2">
            {price ? (
              <p className="truncate text-small font-bold text-ink lining-nums">{price}</p>
            ) : null}
            <h3 className="text-small font-bold text-primary" data-slot="project-card-name">
              <Link
                href={project.href}
                data-stretched=""
                className="block min-h-6 truncate rounded-xs font-bold leading-6 text-primary no-underline outline-none after:absolute after:inset-0 after:z-10 after:content-['']"
              >
                {project.name}
              </Link>
            </h3>
            {sizesOnOffer.length > 0 ? (
              <ul className="flex gap-x-1 overflow-hidden text-caption font-semibold whitespace-nowrap text-ink [&>li+li]:before:mr-1 [&>li+li]:before:text-muted [&>li+li]:before:content-['·']">
                {sizesOnOffer.map((size) => (
                  <li key={size}>{translate("property.bhk", { count: size })}</li>
                ))}
              </ul>
            ) : null}
            <p className="flex items-center gap-1 text-caption text-muted">
              <Icon icon={MapPin} size="sm" className="shrink-0 text-primary" />
              <span className="truncate">{project.locality}</span>
            </p>
          </div>
        </article>
      );
    }
    return (
      <article
        data-slot="project-card"
        data-layout="compact"
        className={cn(
          "group/project group/card relative flex h-full min-h-22 gap-3 overflow-hidden rounded-xl border border-line bg-surface p-1",
          "transition-[box-shadow,border-color] duration-(--dur) hover:border-line-strong hover:shadow-hover",
          "has-[a[data-stretched]:focus-visible]:outline-3 has-[a[data-stretched]:focus-visible]:outline-offset-3 has-[a[data-stretched]:focus-visible]:outline-primary",
          className,
        )}
      >
        <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-canvas-sunken">
          <CardCover
            src={project.cover?.src}
            alt={project.cover?.alt}
            sizes={COMPACT_SIZES}
            priority={priority}
          />
          {badge ? (
            <div className="pointer-events-none absolute bottom-1 left-1 z-10">{badge}</div>
          ) : null}
          {project.featured ? <BlueTick size="sm" className="absolute top-1 right-1" /> : null}
        </div>
        {/* The heart sits flush at the top right of the card; the text keeps clear of it. */}
        {save ? <div className="[&>button]:top-0 [&>button]:right-0">{save}</div> : null}
        <div
          className={cn(
            "flex min-w-0 flex-1 flex-col justify-center py-1",
            save ? "pr-10" : "pr-2",
          )}
        >
          {price ? (
            <p className="truncate text-small font-bold text-ink lining-nums">{price}</p>
          ) : null}
          <h3 className="text-small font-bold text-primary" data-slot="project-card-name">
            <Link
              href={project.href}
              data-stretched=""
              className="block min-h-6 truncate rounded-xs font-bold leading-6 text-primary no-underline outline-none after:absolute after:inset-0 after:z-10 after:content-['']"
            >
              {project.name}
            </Link>
          </h3>
          {sizesOnOffer.length > 0 ? (
            <ul className="flex gap-x-1 overflow-hidden text-caption font-semibold whitespace-nowrap text-ink [&>li+li]:before:mr-1 [&>li+li]:before:text-muted [&>li+li]:before:content-['·']">
              {sizesOnOffer.map((size) => (
                <li key={size}>{translate("property.bhk", { count: size })}</li>
              ))}
            </ul>
          ) : null}
          <p className="flex items-center gap-1 text-caption text-muted">
            <Icon icon={MapPin} size="sm" className="shrink-0 text-primary" />
            <span className="truncate">{project.locality}</span>
          </p>
        </div>
      </article>
    );
  }

  const list = layout === "list";
  const card = (
    <article
      data-slot="project-card"
      data-layout={layout}
      className={cn(
        "group/project relative flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface",
        "transition-[box-shadow,border-color] duration-(--dur) hover:border-line-strong hover:shadow-hover",
        "has-[a[data-stretched]:focus-visible]:outline-3 has-[a[data-stretched]:focus-visible]:outline-offset-3 has-[a[data-stretched]:focus-visible]:outline-primary",
        list && "@xl:flex-row",
        !list && className,
      )}
    >
      <div
        className={cn(
          "relative aspect-16/10 shrink-0 overflow-hidden bg-canvas-sunken",
          list && "@xl:aspect-auto @xl:min-h-52 @xl:w-2/5",
        )}
      >
        <CardCover
          src={project.cover?.src}
          alt={project.cover?.alt}
          sizes={sizes}
          priority={priority}
        />
        {project.prime || project.status || project.resale || project.offerType ? (
          <div
            className={cn(
              "pointer-events-none absolute top-3 left-3 z-10 flex flex-wrap gap-2",
              // With a heart in the top right corner, the badges wrap before they reach it.
              save && "right-14",
            )}
          >
            {project.prime ? (
              <Badge tone="prime">{translate("domain.projectCard.prime")}</Badge>
            ) : null}
            {project.status ? (
              <Badge tone="outline">{translate(STATUS_KEYS[project.status])}</Badge>
            ) : null}
            {project.resale ? (
              <Badge tone="outline">{translate("domain.projectCard.resale")}</Badge>
            ) : null}
            {project.offerType ? (
              <Badge tone="outline">{translate(OFFER_KEYS[project.offerType])}</Badge>
            ) : null}
          </div>
        ) : null}
        {project.featured ? <BlueTick className="absolute right-3 bottom-3" /> : null}
      </div>
      {save}
      {/* In the list layout the heart sits at the card's right edge, so the text keeps clear of it. */}
      <div className={cn("flex min-w-0 flex-1 flex-col gap-2 p-4", list && "@xl:p-5 @xl:pr-14")}>
        {project.developerName ? (
          project.developerHref ? (
            <Link
              href={project.developerHref}
              className="relative z-20 w-fit font-bold text-overline text-cta-text no-underline hover:underline"
            >
              {project.developerName}
            </Link>
          ) : (
            <span className="text-overline text-cta-text">{project.developerName}</span>
          )
        ) : null}
        <h3 className="text-h3 text-primary" data-slot="project-card-name">
          <Link
            href={project.href}
            data-stretched=""
            className="rounded-xs font-(weight:--display-weight) text-primary no-underline outline-none after:absolute after:inset-0 after:z-10 after:content-['']"
          >
            {project.name}
          </Link>
        </h3>
        <p className="flex items-center gap-2 text-small text-muted">
          <Icon icon={MapPin} className="shrink-0 text-primary" />
          <span className="truncate">
            {project.city
              ? translate("domain.projectCard.location", {
                  locality: project.locality,
                  city: project.city,
                })
              : project.locality}
          </span>
        </p>
        {price ? <p className="text-title lining-nums">{price}</p> : null}
        {sizesOnOffer.length > 0 ? (
          <ul className="mt-1 flex flex-wrap gap-2">
            {sizesOnOffer.map((size) => (
              <li
                key={size}
                className="inline-flex h-7 items-center rounded-pill bg-canvas-sunken px-3 text-caption font-semibold text-ink"
              >
                {translate("property.bhk", { count: size })}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </article>
  );
  // The list layout follows the width of the card's own box, so it needs one to measure.
  return list ? <div className={cn("@container h-full", className)}>{card}</div> : card;
}

/** The card while its data loads: the same box, so the page does not jump. */
function ProjectCardSkeleton({
  layout = "grid",
  className,
}: {
  layout?: ProjectCardLayout;
  className?: string;
}) {
  if (layout === "mini") {
    return (
      <div
        data-slot="project-card-skeleton"
        data-layout="mini"
        aria-hidden="true"
        className={cn(
          "flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface",
          className,
        )}
      >
        <Skeleton className="aspect-3/2 w-full rounded-none" />
        <div className="flex flex-col gap-2 p-2">
          <Skeleton shape="text" className="w-2/5" />
          <Skeleton shape="text" className="w-4/5" />
          <Skeleton shape="text" className="w-3/5" />
        </div>
      </div>
    );
  }
  if (layout === "compact") {
    return (
      <div
        data-slot="project-card-skeleton"
        data-layout="compact"
        aria-hidden="true"
        className={cn(
          "flex h-full min-h-22 gap-3 overflow-hidden rounded-xl border border-line bg-surface p-1",
          className,
        )}
      >
        <Skeleton className="size-20 shrink-0 rounded-lg" />
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-2 py-1 pr-3">
          <Skeleton shape="text" className="w-2/5" />
          <Skeleton shape="text" className="w-4/5" />
          <Skeleton shape="text" className="w-3/5" />
        </div>
      </div>
    );
  }
  return (
    <div
      data-slot="project-card-skeleton"
      aria-hidden="true"
      className={cn(
        "flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface",
        className,
      )}
    >
      <Skeleton className="aspect-16/10 w-full rounded-none" />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <Skeleton shape="text" className="w-2/5" />
        <Skeleton shape="title" className="w-4/5" />
        <Skeleton shape="text" className="w-3/5" />
        <Skeleton shape="text" className="w-1/2" />
        <div className="flex gap-2">
          <Skeleton className="h-7 w-16 rounded-pill" />
          <Skeleton className="h-7 w-16 rounded-pill" />
        </div>
      </div>
    </div>
  );
}

export { BlueTick, ProjectCard, ProjectCardSkeleton, projectPriceText };
export type { ProjectCardData, ProjectCardLayout, ProjectStatus };

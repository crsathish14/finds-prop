import { MapPin } from "lucide-react";
import type { ReactNode } from "react";
import { initialsOf } from "@/components/domain/agent-card";
import { Container } from "@/components/layout/container";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Heading } from "@/components/ui/heading";
import { Icon } from "@/components/ui/icon";
import { Link } from "@/components/ui/link";
import { Text } from "@/components/ui/text";
import type { Translate } from "@/lib/format";
import type { BuilderView } from "./schemas";
import { builderLogo, builderWebsite } from "./view";

type BuilderProfileProps = {
  builder: BuilderView;
  supabaseUrl: string;
  /** The reveal control, a client island the page builds. */
  contact: ReactNode;
  translate: Translate;
  /** Where "Browse projects" leads. */
  projectsHref: string;
  /** "See in 3D" (ADR-235): the builder's world at /explore, only while FLAG_EXPLORE_3D is on. */
  exploreHref?: string | null | undefined;
};

/**
 * One builder's own page: the logo, name, tagline, what the builder says about themselves, the facts (years in business,
 * projects delivered, live listings), every locality they work in, their website and the "Show contact" control. Only what
 * the database function publishes is here, so the phone is never in this page; it arrives when a verified visitor asks. A
 * missing fact is left out whole.
 */
export function BuilderProfile({
  builder,
  supabaseUrl,
  contact,
  translate,
  projectsHref,
  exploreHref = null,
}: BuilderProfileProps) {
  const logo = builderLogo(builder, supabaseUrl);
  const website = builderWebsite(builder);
  const facts = [
    builder.years
      ? {
          key: "years",
          label: translate("domain.agentCard.experience"),
          value: translate("domain.agentCard.years", { count: builder.years }),
        }
      : null,
    builder.projects_delivered
      ? {
          key: "delivered",
          label: translate("builderPage.delivered"),
          value: String(builder.projects_delivered),
        }
      : null,
    builder.listing_count > 0
      ? {
          key: "listings",
          label: translate("domain.agentCard.listings"),
          value: String(builder.listing_count),
        }
      : null,
  ].filter((fact) => fact !== null);
  return (
    <Container size="mid" className="py-10 md:py-14">
      <div className="grid gap-8 md:grid-cols-3 md:items-start">
        <div className="flex flex-col gap-6 md:col-span-2">
          <div className="flex items-center gap-5">
            <Avatar aria-hidden="true" className="size-24 border-4 border-surface shadow-card">
              {logo ? <AvatarImage src={logo} alt="" /> : null}
              <AvatarFallback className="text-h2" aria-hidden="true">
                {initialsOf(builder.name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <span className="mb-2 inline-flex items-center rounded-pill bg-primary-tint px-2 py-1 text-caption font-semibold text-primary">
                {translate("builderPage.badge")}
              </span>
              <Heading as="h1" size="2">
                {builder.name}
              </Heading>
              {builder.tagline ? <Text tone="muted">{builder.tagline}</Text> : null}
            </div>
          </div>

          {builder.description ? (
            <Text className="whitespace-pre-line">{builder.description}</Text>
          ) : null}

          {builder.localities.length > 0 ? (
            <section aria-labelledby="builder-localities" className="flex flex-col gap-3">
              <Heading as="h2" size="3" id="builder-localities">
                {translate("builderPage.localities")}
              </Heading>
              <ul className="flex flex-wrap gap-2">
                {builder.localities.map((locality) => (
                  <li
                    key={locality}
                    className="inline-flex items-center gap-1 rounded-pill border border-line bg-canvas px-3 py-1 text-small text-ink"
                  >
                    <Icon icon={MapPin} size="sm" className="text-primary" />
                    {locality}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <aside className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5 shadow-card">
          {facts.length > 0 ? (
            <dl className="grid grid-flow-col auto-cols-fr divide-x divide-line rounded-md border border-line bg-canvas">
              {facts.map((fact) => (
                <div key={fact.key} className="min-w-0 px-3 py-2">
                  <dt className="text-caption text-muted">{fact.label}</dt>
                  <dd className="truncate text-title-sm text-ink">{fact.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {contact}
          {website ? (
            <Link
              href={website}
              external
              newTabLabel={translate("common.opensInNewTab")}
              variant="arrow"
            >
              {translate("builderPage.website")}
            </Link>
          ) : null}
          <Link href={projectsHref} variant="arrow">
            {translate("builderPage.browse")}
          </Link>
          {exploreHref ? (
            <Link href={exploreHref} variant="arrow">
              {translate("explore3d.seeIn3d")}
            </Link>
          ) : null}
        </aside>
      </div>
    </Container>
  );
}

import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { SectionGrid } from "@/components/domain/section-grid";
import { Container } from "@/components/layout/container";
import { Alert } from "@/components/patterns/alert";
import { Breadcrumb } from "@/components/patterns/breadcrumb";
import { EmptyState } from "@/components/patterns/empty-state";
import { Button } from "@/components/ui/button";
import { Heading, TitleWithEmphasis } from "@/components/ui/heading";
import { Icon } from "@/components/ui/icon";
import { Link } from "@/components/ui/link";
import { Text } from "@/components/ui/text";
import { ProjectsListFrame } from "./projects-navigation.client";
import { ProjectsRetry, ProjectsRetryView } from "./projects-retry.client";

const NOTHING = () => undefined;

type ProjectsScreenProps = {
  /** "failed" when the read failed: the alert and Try again are drawn. */
  status: "ok" | "failed";
  /** The project cards, already made by the page. None is the "coming soon" state. */
  cards: readonly ReactNode[];
  /** The region's name, when the site content has one; the heading stays neutral without it. */
  regionName?: string | undefined;
  /** Where "Browse homes" leads when there are no projects. */
  browseHref: string;
  /** The filter panel, drawn beside the list from 1024 px (WEB-BL-019). Left out when the city has no projects. */
  rail?: ReactNode;
  /** The bar above the list: Filters button, count, sort and applied chips. */
  toolbar?: ReactNode;
  /** The state for filters that match nothing. Without it, no cards means the city has no projects ("coming soon"). */
  noMatch?: ReactNode;
  /** Design Lab only: nothing is asked of the server. */
  preview?: boolean;
  /** Design Lab only: several screens on one board need their own heading level and id. */
  titleAs?: "h1" | "h2";
  titleId?: string;
};

/**
 * The projects page below the site header (S4-T09, ADR-046): the breadcrumb, "New launches", the
 * heading ("Projects in {region}", or "New projects" when the site content has no region name) with its
 * line, then the grid of project cards, the "coming soon" state, or the failed state with Try again.
 * It fetches nothing and holds no state, so the Design Lab draws every state with sample projects.
 * Filters, sort, count and chips come in as `rail`, `toolbar` and `noMatch` (WEB-BL-019, ADR-272); the screen only places them.
 * The list sits in `ProjectsListFrame`, which shows the loading skeleton while a filter change is on its way (the page's
 * navigation provider says so); without a provider, as in the Design Lab, it shows the list as it is.
 */
export function ProjectsScreen({
  status,
  cards,
  regionName,
  browseHref,
  rail,
  toolbar,
  noMatch,
  preview = false,
  titleAs = "h1",
  titleId = "projects-title",
}: ProjectsScreenProps) {
  const translate = useTranslations("projects.list");
  const region = regionName?.trim();
  const title = region ? translate("titleIn", { region }) : translate("title");

  return (
    <Container className="py-6 md:py-8">
      <div className="mb-6 flex flex-col gap-2">
        <Breadcrumb
          navLabel={translate("crumb.nav")}
          backLabel={translate("crumb.backHome")}
          items={[
            { label: translate("crumb.home"), href: "/" },
            { label: translate("crumb.projects") },
          ]}
        />
        <Text as="span" variant="overline" tone="accent">
          {translate("overline")}
        </Text>
        <Heading as={titleAs} size="1" id={titleId} tabIndex={-1}>
          <TitleWithEmphasis title={title} emphasis={region} />
        </Heading>
        <Text tone="muted">{translate("sub")}</Text>
      </div>

      {status === "failed" ? (
        <Alert
          tone="danger"
          title={translate("error.title")}
          action={
            preview ? (
              <ProjectsRetryView label={translate("error.retry")} onRetry={NOTHING} />
            ) : (
              <ProjectsRetry label={translate("error.retry")} />
            )
          }
        >
          {translate("error.body")}
        </Alert>
      ) : (
        <div className={rail ? "grid gap-8 lg:grid-cols-[17.5rem_minmax(0,1fr)]" : undefined}>
          {rail ? (
            <div className="hidden self-start lg:sticky lg:top-24 lg:block">{rail}</div>
          ) : null}
          <div className="flex min-w-0 flex-col gap-5">
            {toolbar}
            <ProjectsListFrame>
              {cards.length > 0 ? (
                <section aria-label={translate("listLabel")}>
                  <SectionGrid
                    variant="cards"
                    className={rail ? "portal:grid-cols-2 xl:grid-cols-3" : ""}
                  >
                    {cards}
                  </SectionGrid>
                </section>
              ) : (
                (noMatch ?? (
                  <div role="status" data-slot="projects-empty">
                    <EmptyState
                      as="h2"
                      title={translate("empty.title")}
                      description={translate("empty.body")}
                    >
                      <Button asChild variant="primary">
                        <Link
                          href={browseHref}
                          className="text-on-primary no-underline hover:text-on-primary"
                        >
                          {translate("empty.browse")}
                          <Icon icon={ArrowRight} size="sm" />
                        </Link>
                      </Button>
                    </EmptyState>
                  </div>
                ))
              )}
            </ProjectsListFrame>
          </div>
        </div>
      )}
    </Container>
  );
}

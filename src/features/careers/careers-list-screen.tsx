import { useTranslations } from "next-intl";
import { CareersBanner } from "@/components/domain/careers-banner";
import { CareersPoints } from "@/components/domain/careers-points";
import { CareersSteps } from "@/components/domain/careers-steps";
import { HomeSection } from "@/components/domain/home-section";
import { JobCard, type JobCardData } from "@/components/domain/job-card";
import { JobFilters } from "@/components/domain/job-filters";
import { JobRowWide } from "@/components/domain/job-row-wide";
import { SectionHead } from "@/components/domain/section-head";
import { Container } from "@/components/layout/container";
import { Breadcrumb } from "@/components/patterns/breadcrumb";
import { EmptyState } from "@/components/patterns/empty-state";
import { PaginationBar } from "@/components/patterns/pagination-bar";
import { Button } from "@/components/ui/button";
import { Heading } from "@/components/ui/heading";
import { Link } from "@/components/ui/link";
import { Text } from "@/components/ui/text";
import type { CareersPageContent } from "@/features/site";
import { EMPLOYMENT_TYPES, WORK_MODES } from "./constants";
import { careersListMode } from "./list-mode";
import { CAREERS_PATH, jobPath, jobsHref, type PublicJobParams } from "./page-params";
import type { CareersPageData } from "./queries";
import type { JobCardView } from "./view";

/** The facts a card draws, from a job of the list (an empty experience is left out, never drawn blank). */
export function jobCardDataOf(job: JobCardView): JobCardData {
  return {
    href: jobPath(job.slug),
    title: job.title,
    department: job.department?.name ?? null,
    location: job.location,
    workMode: job.workMode,
    employmentType: job.employmentType,
    experience: job.experience === "" ? undefined : job.experience,
    summary: job.summary === "" ? undefined : job.summary,
    snippet: job.snippet,
    salaryNote: job.salaryNote,
    closesAt: job.closesAt,
  };
}

const BANNER_ID = "careers-banner-title";
const POINTS_ID = "careers-how-we-work-title";
const JOBS_ID = "careers-open-jobs-title";
const STEPS_ID = "careers-how-to-apply-title";
/** The place the banner's button leads to. */
const OPEN_JOBS_ANCHOR = "open-jobs";
/** The most places the banner names before it says how many more there are. */
const BANNER_PLACES_MAX = 3;

type CareersListScreenProps = {
  data: CareersPageData;
  /** What the address asked for (the department here is the one that really exists, see `data.department`). */
  params: PublicJobParams;
  /** The words and picture of the page, from the site content (or its starting words): nothing is written here. */
  content: CareersPageContent;
  /** The first duties of each job the page draws in full width, by the job's address. */
  duties?: Record<string, readonly string[]> | undefined;
};

/**
 * The public Careers list below the header (ADR-143 section 4, WEB-BL-022). What it shows follows `careersListMode`: on
 * the first page with nothing chosen, the banner, "How we work", the open jobs (wide rows for one to three jobs, cards
 * for more, the search box and filters from seven) and "How to apply"; on a later page or a filtered list, the jobs only,
 * under one level-1 title. Every sentence of the banner and the sections is the admin's (a box left empty or a section
 * hidden is not drawn); only the fixed labels are in the message catalogue. Every choice is in the address
 * (`?q=&department=&location=&mode=&type=&page=`), so a filtered list can be linked, works without scripts and the back
 * button restores it. Search words are drawn as text with the matches marked (JobCard), never as HTML. The page hands it
 * what to show, so it reads nothing itself.
 */
export function CareersListScreen({ data, params, content, duties = {} }: CareersListScreenProps) {
  const translate = useTranslations("careers");
  const { list, filters, department } = data;
  const mode = careersListMode(data, params);
  const choice: PublicJobParams = { ...params, department };
  const summary = translate(mode.filtering ? "filters.summaryFiltered" : "filters.summary", {
    count: list.total,
  });

  const breadcrumb = (
    <Breadcrumb
      navLabel={translate("page.crumb.nav")}
      backLabel={translate("page.crumb.backHome")}
      items={[
        { label: translate("page.crumb.home"), href: "/" },
        { label: translate("page.crumb.careers") },
      ]}
    />
  );

  const filterBar = (
    <JobFilters
      action={CAREERS_PATH}
      search={{ value: params.query }}
      filters={[
        {
          name: "department",
          label: translate("filters.department"),
          allLabel: translate("filters.allDepartments"),
          value: department,
          options: filters.departments.map((item) => ({ value: item.slug, label: item.name })),
        },
        {
          name: "location",
          label: translate("filters.location"),
          allLabel: translate("filters.allLocations"),
          value: params.location,
          options: filters.locations.map((place) => ({ value: place, label: place })),
        },
        {
          name: "mode",
          label: translate("filters.workMode"),
          allLabel: translate("filters.allWorkModes"),
          value: params.mode,
          options: WORK_MODES.map((workMode) => ({
            value: workMode,
            label: translate(`workMode.${workMode}`),
          })),
        },
        {
          name: "type",
          label: translate("filters.type"),
          allLabel: translate("filters.allTypes"),
          value: params.type,
          options: EMPLOYMENT_TYPES.map((type) => ({
            value: type,
            label: translate(`employmentType.${type}`),
          })),
        },
      ]}
      summary={summary}
      clearHref={mode.filtering ? CAREERS_PATH : undefined}
    />
  );

  // The jobs themselves: wide rows for one to three open jobs, the cards otherwise, and the page links under them.
  const jobs =
    list.items.length === 0 ? (
      <EmptyState title={translate("noMatches.title")} description={translate("noMatches.text")}>
        <Button asChild variant="primary">
          <Link href={CAREERS_PATH} className="text-on-primary no-underline hover:text-on-primary">
            {translate("noMatches.reset")}
          </Link>
        </Button>
      </EmptyState>
    ) : mode.rows ? (
      <ul className="flex flex-col gap-6">
        {list.items.map((job) => (
          <li key={job.id} className="min-w-0">
            <JobRowWide job={jobCardDataOf(job)} duties={duties[job.slug] ?? []} />
          </li>
        ))}
      </ul>
    ) : (
      <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {list.items.map((job) => (
          <li key={job.id} className="min-w-0">
            <JobCard job={jobCardDataOf(job)} />
          </li>
        ))}
      </ul>
    );
  const pagination = (
    <PaginationBar
      page={list.page}
      pageCount={list.pageCount}
      hrefFor={(page) => jobsHref({ ...choice, page })}
    />
  );

  // A later page or a filtered list: the jobs only, under the page's one level-1 title.
  if (!mode.landing) {
    return (
      <Container className="py-6 md:py-8">
        {breadcrumb}
        <Heading as="h1" size="1" className="mt-6 mb-6">
          {content.openJobsHeading ?? translate("page.title")}
        </Heading>
        <div className="flex flex-col gap-6">
          {filterBar}
          {jobs}
          {pagination}
        </div>
      </Container>
    );
  }

  const nothingOpen = data.nothingOpen;
  // The place of the banner comes from the open jobs, so nobody has to keep it up to date by hand.
  const placeList = filters.locations.slice(0, BANNER_PLACES_MAX).join(", ");
  const morePlaces = filters.locations.length - BANNER_PLACES_MAX;
  const place =
    filters.locations.length === 0
      ? undefined
      : morePlaces > 0
        ? translate("banner.morePlaces", { places: placeList, count: morePlaces })
        : placeList;
  const openCount =
    !nothingOpen && !mode.filters ? (
      <Text tone="muted">{translate("filters.summary", { count: list.total })}</Text>
    ) : null;

  return (
    <>
      <Container className="py-6 md:py-8">
        {breadcrumb}
        <CareersBanner
          className="mt-6"
          id={BANNER_ID}
          title={content.headline}
          emphasis={content.emphasis}
          eyebrow={content.eyebrow}
          text={content.text}
          action={
            !nothingOpen && content.buttonLabel
              ? { label: content.buttonLabel, href: `#${OPEN_JOBS_ANCHOR}` }
              : undefined
          }
          place={nothingOpen ? undefined : place}
          image={content.image}
        />
      </Container>
      {content.howWeWork ? (
        <HomeSection labelledBy={content.howWeWork.heading ? POINTS_ID : undefined}>
          <CareersPoints
            id={POINTS_ID}
            heading={content.howWeWork.heading}
            items={content.howWeWork.points}
          />
        </HomeSection>
      ) : null}
      <HomeSection tone="band" labelledBy={content.openJobsHeading ? JOBS_ID : undefined}>
        <div id={OPEN_JOBS_ANCHOR} className="scroll-mt-24" />
        {content.openJobsHeading ? (
          <SectionHead title={content.openJobsHeading} id={JOBS_ID} action={openCount} />
        ) : (
          openCount
        )}
        {nothingOpen ? (
          <EmptyState
            title={translate("empty.title")}
            description={translate("empty.text")}
            as={content.openJobsHeading ? "h3" : "h2"}
          />
        ) : (
          <div className="flex flex-col gap-6">
            {mode.filters ? filterBar : null}
            {jobs}
            {pagination}
          </div>
        )}
      </HomeSection>
      {!nothingOpen && content.howToApply ? (
        <HomeSection labelledBy={content.howToApply.heading ? STEPS_ID : undefined}>
          <CareersSteps
            id={STEPS_ID}
            heading={content.howToApply.heading}
            items={content.howToApply.steps}
          />
        </HomeSection>
      ) : null}
    </>
  );
}

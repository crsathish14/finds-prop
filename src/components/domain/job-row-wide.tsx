/**
 * JobRowWide: one open job drawn across the full width, with its first duties.
 * Purpose: while only a few jobs are open (three or fewer) the Careers page shows each one in full width, so a visitor
 *   reads what the work is before opening it (WEB-BL-022, ADR-271). Owner: design system. It holds no state and
 *   fetches nothing: the page passes the job's facts and its first duties, already read from the database.
 * Props: job (the same facts as JobCard: href, title, department, location, workMode, employmentType, experience,
 *   salaryNote, closesAt; a search snippet and summary are not drawn here), duties (the first points of what the job
 *   involves, at most three are expected; the column is left out when there are none), className. Missing facts are
 *   left out, never shown blank.
 * Responsive: one column on a phone (facts, button, then duties); from 768 px the facts and the button are on the left
 *   and the duties on the right.
 * Accessibility: an article with the title as a level-3 heading. The one link is the "View job and apply" button; its
 *   accessible name adds the job's title, so three rows are not three identical links. Each fact has an icon hidden
 *   from screen readers and a hidden word that says what it is; the duties are a list with decorative ticks.
 * States: default, hover and focus of the button; with and without department, experience, pay, closing date and duties
 *   (JobRowWideSkeleton while loading).
 * Dependencies: Button, Link, Icon, Skeleton, format helpers, next-intl.
 * Tests: careers-parts.test.tsx; Design Lab "Careers" (WEB-BL-022).
 * UX reference: none yet; drawn for the owner's approval (CAREERS_UI_PLAN.md, `/careers`, wide screen).
 */
import { Briefcase, Check, Clock, MapPin, Wallet } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Link } from "@/components/ui/link";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import type { JobCardData } from "./job-card";

type JobRowWideProps = {
  job: Omit<JobCardData, "summary" | "snippet">;
  duties?: readonly string[] | undefined;
  className?: string;
};

function JobRowWide({ job, duties = [], className }: JobRowWideProps) {
  const translate = useTranslations("careers");
  const locale = useLocale();
  const hasSecondLine = Boolean(job.experience || job.salaryNote || job.closesAt);

  return (
    <article
      data-slot="job-row-wide"
      className={cn(
        "grid gap-6 rounded-xl border border-line bg-surface p-6 md:p-8",
        duties.length > 0 ? "md:grid-cols-2 md:gap-10" : "",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-3">
        {job.department ? (
          <p className="text-small font-semibold text-muted [overflow-wrap:anywhere]">
            {job.department}
          </p>
        ) : null}
        <h3 className="text-h3 text-primary [overflow-wrap:anywhere]" data-slot="job-row-title">
          {job.title}
        </h3>
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-body text-ink">
          <li className="flex items-center gap-2 [overflow-wrap:anywhere]">
            <Icon icon={MapPin} size="sm" aria-hidden="true" />
            <span>
              <span className="sr-only">{translate("card.location")} </span>
              {job.location}
            </span>
          </li>
          <li>{translate(`workMode.${job.workMode}`)}</li>
          <li>{translate(`employmentType.${job.employmentType}`)}</li>
        </ul>
        {hasSecondLine ? (
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-small text-muted">
            {job.experience ? (
              <li className="flex items-center gap-2 [overflow-wrap:anywhere]">
                <Icon icon={Briefcase} size="sm" aria-hidden="true" />
                <span>
                  <span className="sr-only">{translate("card.experience")} </span>
                  {job.experience}
                </span>
              </li>
            ) : null}
            {job.salaryNote ? (
              <li className="flex items-center gap-2 [overflow-wrap:anywhere]">
                <Icon icon={Wallet} size="sm" aria-hidden="true" />
                <span>
                  <span className="sr-only">{translate("detail.pay")}: </span>
                  {job.salaryNote}
                </span>
              </li>
            ) : null}
            {job.closesAt ? (
              <li className="flex items-center gap-2">
                <Icon icon={Clock} size="sm" aria-hidden="true" />
                <time dateTime={job.closesAt}>
                  {translate("card.applyBy", { date: formatDate(locale, job.closesAt) })}
                </time>
              </li>
            ) : null}
          </ul>
        ) : null}
        <div className="mt-auto pt-3">
          <Button asChild variant="primary">
            <Link href={job.href} className="text-on-primary no-underline hover:text-on-primary">
              {translate("row.apply")}
              <span className="sr-only">: {job.title}</span>
            </Link>
          </Button>
        </div>
      </div>
      {duties.length > 0 ? (
        <div className="min-w-0 md:border-l md:border-line md:pl-10">
          <h4 className="text-title-sm text-ink">{translate("detail.responsibilities")}</h4>
          <ul className="mt-3 flex flex-col gap-3">
            {duties.map((duty, place) => (
              <li key={place} className="flex items-start gap-3 text-body text-ink">
                <Icon icon={Check} size="sm" aria-hidden="true" className="mt-1 text-primary" />
                <span className="[overflow-wrap:anywhere]">{duty}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </article>
  );
}

/** The loading shape of a row: the title, two lines of facts, the button and three duties. */
function JobRowWideSkeleton({ className }: { className?: string }) {
  return (
    <div
      data-slot="job-row-wide-skeleton"
      aria-hidden="true"
      className={cn(
        "grid gap-6 rounded-xl border border-line bg-surface p-6 md:grid-cols-2 md:gap-10 md:p-8",
        className,
      )}
    >
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-8 w-3/5" />
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="h-4 w-3/5" />
        <Skeleton className="mt-3 h-12 w-48" />
      </div>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-11/12" />
        <Skeleton className="h-5 w-4/5" />
      </div>
    </div>
  );
}

export { JobRowWide, JobRowWideSkeleton };
export type { JobRowWideProps };

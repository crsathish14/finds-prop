import { JobRowWideSkeleton } from "@/components/domain/job-row-wide";
import { Container } from "@/components/layout/container";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * What the Careers page shows while its jobs are read, in the shape of the new layout (WEB-BL-022): the banner (words on
 * the left, a panel on the right), "How we work" (a heading and four points), one wide job row and the three steps, as
 * skeleton blocks, so nothing jumps when the page arrives. A later page or a filtered list is shorter than this; the
 * page is only ever a little longer, never a different shape. The page's `loading.tsx` names it as busy.
 */
export function CareersListSkeleton() {
  return (
    <div aria-hidden="true">
      <Container className="py-6 md:py-8">
        <Skeleton className="h-5 w-40" />
        <div className="mt-6 grid overflow-hidden rounded-xl border border-line bg-surface lg:grid-cols-2">
          <div className="flex flex-col items-start gap-5 p-6 md:p-10 lg:justify-center lg:p-14">
            <Skeleton className="h-4 w-40" />
            <Skeleton shape="title" className="h-12 w-full max-w-md" />
            <Skeleton shape="text" className="w-full max-w-xl" />
            <Skeleton shape="text" className="w-4/5 max-w-lg" />
            <Skeleton className="h-13 w-48" />
          </div>
          <Skeleton className="min-h-56 rounded-none lg:min-h-96" />
        </div>
      </Container>
      <section className="py-section">
        <Container className="grid gap-6 lg:grid-cols-3 lg:gap-10">
          <Skeleton shape="title" className="h-9 w-2/3 max-w-xs" />
          <ul className="grid gap-6 md:grid-cols-2 md:gap-8 lg:col-span-2">
            {[0, 1, 2, 3].map((place) => (
              <li key={place} className="flex flex-col gap-2 border-t-2 border-line pt-4">
                <Skeleton className="h-6 w-3/5" />
                <Skeleton shape="text" className="w-full" />
                <Skeleton shape="text" className="w-4/5" />
              </li>
            ))}
          </ul>
        </Container>
      </section>
      <section className="bg-canvas-sunken py-section">
        <Container className="flex flex-col gap-6">
          <Skeleton shape="title" className="h-9 w-48" />
          <JobRowWideSkeleton />
        </Container>
      </section>
      <section className="py-section">
        <Container className="flex flex-col gap-6">
          <Skeleton shape="title" className="h-9 w-48" />
          <ul className="grid gap-6 md:grid-cols-2 md:gap-8 lg:grid-cols-3">
            {[0, 1, 2].map((place) => (
              <li key={place} className="flex items-start gap-4">
                <Skeleton className="size-10 shrink-0 rounded-pill" />
                <div className="flex w-full flex-col gap-2">
                  <Skeleton className="h-6 w-3/5" />
                  <Skeleton shape="text" className="w-full" />
                </div>
              </li>
            ))}
          </ul>
        </Container>
      </section>
    </div>
  );
}

/** What a job page shows while the job is read: the badges, the title, a few facts and a few lines of text. */
export function JobSkeleton() {
  return (
    <Container className="py-6 md:py-8">
      <div aria-hidden="true" className="flex max-w-3xl flex-col gap-6">
        <div className="flex gap-2">
          <Skeleton className="h-6 w-24 rounded-pill" />
          <Skeleton className="h-6 w-16 rounded-pill" />
        </div>
        <Skeleton shape="title" className="h-10 w-full" />
        <Skeleton shape="text" className="w-4/5" />
        <div className="grid gap-3 md:grid-cols-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
        <Skeleton className="h-13 w-48" />
        <div className="flex flex-col gap-3">
          <Skeleton shape="text" className="w-full" />
          <Skeleton shape="text" className="w-full" />
          <Skeleton shape="text" className="w-3/5" />
        </div>
      </div>
    </Container>
  );
}

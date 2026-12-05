import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Heading } from "@/components/ui/heading";
import { ExploreScreen } from "@/features/explore";
import { NO_INDEX } from "@/features/seo";
import { getFeatureFlags, getTranslate } from "@/features/site";

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslate();
  return {
    title: translate("explore3d.pageTitle"),
    description: translate("explore3d.pageDescription"),
    ...NO_INDEX,
  };
}

/**
 * Explore in 3D (ADR-235): the city, a builder's world, a project and its floors in one 3D scene; each step is in the
 * address. Behind FLAG_EXPLORE_3D: while it is off the page does not exist and nothing links to it. Search engines
 * are kept out (`noindex`); the builder and project pages stay the ones that rank. The page only composes.
 */
export default async function ExplorePage({ searchParams }: PageProps) {
  if (!getFeatureFlags().explore3d) notFound();
  const translate = await getTranslate();
  return (
    <main id="main" className="flex-1">
      <Heading as="h1" size="1" className="sr-only">
        {translate("explore3d.pageTitle")}
      </Heading>
      <Suspense fallback={<div className="h-(--explore-stage-h) w-full bg-canvas" />}>
        <ExploreScreen searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

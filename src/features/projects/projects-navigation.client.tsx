"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useTransition,
  type ComponentType,
  type ReactNode,
} from "react";
import { ProjectCardSkeleton } from "@/components/domain/project-card";
import type { ProjectFilterValues } from "@/components/domain/project-filters";
import { SectionGrid } from "@/components/domain/section-grid";
import { PROJECTS_PATH } from "./address";
import { projectFiltersToQuery, type ProjectFilters } from "./filter-schemas";

/**
 * How the projects page changes its address (WEB-BL-019, frontend.md 6.1 rule 3). One place decides it, so the rail,
 * the bar, the chips, the sort and the phone sheet share one pending state, as the resale page's do:
 * - a change from the wide rail, the bar or a chip replaces the address and keeps the scroll position;
 * - the phone sheet's Show button pushes once and starts at the top.
 * While the new page is on its way `pending` is true, and the list shows its loading skeleton at once.
 * The Design Lab draws the parts without a provider, so nothing there navigates.
 */

/** The place search box the page gives (a client component of the search feature), so this feature never imports it. */
export type ProjectPlaceBox = ComponentType<{
  id: string;
  values: ProjectFilterValues;
  onChange: (next: ProjectFilterValues) => void;
  applyWhileTyping?: boolean;
}>;

type ProjectsNavigation = {
  filters: ProjectFilters;
  pending: boolean;
  placeBox: ProjectPlaceBox | undefined;
  go: (next: ProjectFilters, mode?: "replace" | "push") => void;
};

const NavigationContext = createContext<ProjectsNavigation | null>(null);

export function ProjectsNavigationProvider({
  filters,
  placeBox,
  children,
}: {
  filters: ProjectFilters;
  placeBox?: ProjectPlaceBox | undefined;
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const go = useCallback(
    (next: ProjectFilters, mode: "replace" | "push" = "replace") => {
      const query = projectFiltersToQuery(next);
      const href = query === "" ? PROJECTS_PATH : `${PROJECTS_PATH}?${query}`;
      startTransition(() => {
        if (mode === "push") router.push(href);
        else router.replace(href, { scroll: false });
      });
    },
    [router],
  );
  const value = useMemo(
    () => ({ filters, pending, placeBox, go }),
    [filters, pending, placeBox, go],
  );
  return <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>;
}

export function useProjectsNavigation(): ProjectsNavigation {
  const value = useContext(NavigationContext);
  if (value === null) throw new Error("useProjectsNavigation needs a ProjectsNavigationProvider");
  return value;
}

/** How many loading cards stand in for the list: as many as a first row needs on a wide screen. */
const SKELETON_CARDS = 6;

/** The loading cards that stand in for the list while a filter change is on its way (the Design Lab draws it too). */
export function ProjectsListLoading() {
  const translate = useTranslations("projects.list");
  return (
    <div data-slot="projects-loading" aria-busy="true">
      <p role="status" className="sr-only">
        {translate("loadingTitle")}
      </p>
      <SectionGrid variant="cards" className="portal:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: SKELETON_CARDS }, (_unused, index) => (
          <ProjectCardSkeleton key={index} />
        ))}
      </SectionGrid>
    </div>
  );
}

/**
 * The list of the projects page: the cards, or the loading skeleton while a new page is on its way. Without a provider
 * (the Design Lab) it only passes the cards on.
 */
export function ProjectsListFrame({ children }: { children: ReactNode }) {
  const navigation = useContext(NavigationContext);
  if (navigation === null || !navigation.pending) return <>{children}</>;
  return <ProjectsListLoading />;
}

"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { buildSearchHref } from "./params";
import type { SearchParams } from "./schemas";

/**
 * How the results page changes its address (frontend.md 6.1 rule 3). One place decides it, so the
 * rail, the bar, the chips and "Show more" cannot differ:
 * - a change from the wide rail, the bar or a chip replaces the address and keeps the scroll position;
 * - the phone sheet's Show button pushes once and starts at the top;
 * - Try again asks the server again without changing the address.
 * While the new page is on its way `pending` is true, and the list shows its loading skeleton.
 * In the Design Lab (`preview`) nothing navigates, so a specimen cannot leave the board.
 */
type SearchNavigation = {
  params: SearchParams;
  /** The name of the city the address names (ADR-264), for its chip; the page has checked the key. */
  cityName: string | undefined;
  pending: boolean;
  /** True while the page that is on its way is a longer list ("Show more"): the cards stay put. */
  pendingMore: boolean;
  /** True in the Design Lab, where nothing navigates (the filters then keep their pictured Locality list). */
  preview: boolean;
  go: (next: Partial<SearchParams>, mode?: "replace" | "push") => void;
  retry: () => void;
};

const NavigationContext = createContext<SearchNavigation | null>(null);

export function SearchNavigationProvider({
  params,
  cityName,
  preview = false,
  children,
}: {
  params: SearchParams;
  cityName?: string | undefined;
  preview?: boolean;
  children: ReactNode;
}) {
  return preview ? (
    <PreviewNavigation params={params} cityName={cityName}>
      {children}
    </PreviewNavigation>
  ) : (
    <LiveNavigation params={params} cityName={cityName}>
      {children}
    </LiveNavigation>
  );
}

/** The Design Lab's navigation: it shows the state it is given and goes nowhere. */
function PreviewNavigation({
  params,
  cityName,
  children,
}: {
  params: SearchParams;
  cityName: string | undefined;
  children: ReactNode;
}) {
  const value = useMemo<SearchNavigation>(
    () => ({
      params,
      cityName,
      pending: false,
      pendingMore: false,
      preview: true,
      go: () => undefined,
      retry: () => undefined,
    }),
    [params, cityName],
  );
  return <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>;
}

function LiveNavigation({
  params,
  cityName,
  children,
}: {
  params: SearchParams;
  cityName: string | undefined;
  children: ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [asksMore, setAsksMore] = useState(false);

  const go = useCallback(
    (next: Partial<SearchParams>, mode: "replace" | "push" = "replace") => {
      const href = buildSearchHref(next);
      setAsksMore(next.show !== undefined && next.show > params.show);
      startTransition(() => {
        if (mode === "push") router.push(href);
        else router.replace(href, { scroll: false });
      });
    },
    [params.show, router],
  );

  const retry = useCallback(() => {
    startTransition(() => router.refresh());
  }, [router]);

  const value = useMemo(
    () => ({
      params,
      cityName,
      pending,
      pendingMore: pending && asksMore,
      preview: false,
      go,
      retry,
    }),
    [params, cityName, pending, asksMore, go, retry],
  );
  return <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>;
}

export function useSearchNavigation(): SearchNavigation {
  const value = useContext(NavigationContext);
  if (value === null) throw new Error("useSearchNavigation needs a SearchNavigationProvider");
  return value;
}

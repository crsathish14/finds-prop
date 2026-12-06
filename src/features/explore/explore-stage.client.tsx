"use client";

import { useTranslations } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Sheet, SheetContent } from "@/components/patterns/sheet";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { trackAnalyticsEvent } from "@/features/analytics";
import type { ActionResult } from "@/types/action";
import { ExploreProjectSheet } from "./explore-project-sheet.client";
import { arriveFromClouds, ExploreWorld } from "./explore-world.client";
import { cityKeyOf } from "./plan/cities";
import {
  headerCityStep,
  hrefOf,
  levelOf,
  parseLook,
  parseStep,
  resolveStep,
  type ExploreLevel,
  type ExploreStep,
} from "./state";
import type { ExploreCityKey, ExploreFloor, ExploreProject } from "./types";

/**
 * ExploreStage: /explore's island (ADR-235). It keeps the 3D world and the address together: every step is its own
 * address (back goes back one step, a step can be shared). A tap moves the world at once (an optimistic step) while
 * the address changes and the server sends the step's extras: the focused project's strip and sheet, and its floors.
 * Tapping empty ground goes back through the same history when it can. A guest's city ("guest-city") has no names;
 * the first tap opens the inline phone sign-in (ADR-171), after which the page refreshes in place with the real city.
 * GA4 events (after consent): explore opened, builder picked, builder opened, project opened, floors opened, and
 * an enquiry started from the scene.
 */

type ExploreMode = "city" | "builder" | "guest-city";

/** The project strip and sheet of the project in the address, drawn by the server. */
type ExploreStagePanel = {
  slug: string;
  name: string;
  locality: string;
  facts: string;
  details: ReactNode;
};

type ExploreStageProps = {
  mode: ExploreMode;
  projects: ExploreProject[];
  cityKey: ExploreCityKey | null;
  /** The city's key as the address holds it ("chennai"), also for cities without a hand-drawn ground. */
  city: string;
  cityName: string;
  /**
   * The city chosen in the site header (its cookie). When it changes while the page is open, the world goes down into
   * that city as its clouds link would; on the first load the address's own city wins.
   */
  headerCity: string;
  /** Floors already read for the project in the address. */
  initialFloors: { projectId: string; floors: ExploreFloor[] } | null;
  loadFloors: (input: { projectId: string }) => Promise<ActionResult<{ floors: ExploreFloor[] }>>;
  /** The page of a project, without the slug ("/projects"). */
  projectBase: string;
  panel: ExploreStagePanel | null;
  /** The inline phone sign-in, drawn by the server (only for a guest's city). */
  signIn: ReactNode;
  /** Shown instead of the scene when the device cannot draw it. */
  fallback: ReactNode;
  /** The same builders and projects as links, hidden from sight, for screen readers and the keyboard. */
  accessibleList: ReactNode;
};

const LEVEL_EVENTS: Partial<Record<ExploreLevel, string>> = {
  picked: "explore_builder_pick",
  builder: "explore_builder_open",
  project: "explore_project_open",
  floors: "explore_floors_open",
};

export function ExploreStage({
  mode,
  projects,
  cityKey,
  city,
  cityName,
  headerCity,
  initialFloors,
  loadFloors,
  projectBase,
  panel,
  signIn,
  fallback,
  accessibleList,
}: ExploreStageProps) {
  const translate = useTranslations("explore3d");
  const router = useRouter();
  const searchParams = useSearchParams();
  const cameFrom = useRef<string[]>([]);
  const [signInOpen, setSignInOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [loaded, setLoaded] = useState<Record<string, ExploreFloor[]>>({});
  // The look (`evening=1`) is read once: the scene is drawn in it for as long as the page is open.
  const [look] = useState(() => parseLook((name) => searchParams.get(name)));

  const step = useMemo<ExploreStep>(() => {
    const parsed = parseStep((name) => searchParams.get(name));
    if (mode === "guest-city") {
      return { city: parsed.city ?? city, pick: null, builder: null, project: null, floors: false };
    }
    const resolved = resolveStep(parsed, projects);
    return { ...resolved, city: resolved.city ?? city };
  }, [searchParams, projects, mode, city]);
  const [shown, setShown] = useOptimistic(step);
  const shownLevel = levelOf(shown);

  const focus = shown.project ? projects.find((one) => one.slug === shown.project) : undefined;
  const sentFloors = initialFloors?.projectId === focus?.id ? initialFloors?.floors : undefined;
  const floors = focus ? (loaded[focus.id] ?? sentFloors ?? null) : null;

  // The floors are asked for as soon as a project is in focus (unless the page sent them), so they open at once.
  useEffect(() => {
    if (!focus || loaded[focus.id] || sentFloors) return;
    let current = true;
    void loadFloors({ projectId: focus.id }).then((result) => {
      if (!current) return;
      setLoaded((known) => ({ ...known, [focus.id]: result.ok ? result.data.floors : [] }));
    });
    return () => {
      current = false;
    };
  }, [focus, loaded, sentFloors, loadFloors]);

  // The browser's own back and forward: what we remember of the way down no longer holds.
  useEffect(() => {
    const forget = () => {
      const here = `${window.location.pathname}${window.location.search}`;
      if (cameFrom.current.at(-1) === here) cameFrom.current.pop();
      else cameFrom.current = [];
    };
    window.addEventListener("popstate", forget);
    return () => window.removeEventListener("popstate", forget);
  }, []);

  // Analytics (after consent): the page opened once, then each step down.
  const level = levelOf(step);
  useEffect(() => {
    trackAnalyticsEvent("explore_open", { mode });
  }, [mode]);
  useEffect(() => {
    const name = LEVEL_EVENTS[level];
    if (name) trackAnalyticsEvent(name, { level });
  }, [level]);

  const onStep = useCallback(
    (next: ExploreStep, how: "push" | "back") => {
      const target = hrefOf(next, look);
      const nextLevel = levelOf(next);
      setSheetOpen(false);
      if (mode === "builder" && (nextLevel === "city" || nextLevel === "picked")) {
        // A guest's builder world has only that builder's projects: the city is another page.
        router.push(
          hrefOf({ ...next, pick: null, builder: null, project: null, floors: false }, look),
        );
        return;
      }
      const here = `${window.location.pathname}${window.location.search}`;
      if (how === "back" && cameFrom.current.at(-1) === target) {
        cameFrom.current.pop();
        router.back();
        return;
      }
      cameFrom.current.push(here);
      startTransition(() => {
        setShown(next);
        router.push(target, { scroll: false });
      });
    },
    [mode, router, setShown, look],
  );

  // A guest's builder world shows only that builder's projects, so it does not follow the header's city.
  const followsHeader = mode !== "builder";

  // An address without a city (the "See in 3D" link of the homepage) is given the city on screen, without a new
  // history entry, so going back after the header's city changed returns to this city rather than the header's new one.
  const addressCity = searchParams.get("city");
  useEffect(() => {
    if (!followsHeader || addressCity || !shown.city) return;
    const address = new URL(window.location.href);
    address.searchParams.set("city", shown.city);
    window.history.replaceState(null, "", `${address.pathname}${address.search}`);
  }, [followsHeader, addressCity, shown.city]);

  // The header's city changed while the page is open (its picker refreshes the page): go down into the new city as its
  // clouds link would (a pushed step, so back returns here). A city without a hand-drawn ground is opened like any
  // other address for it, without the flight through the clouds. Runs after every render: `seen` keeps the header's
  // city and the city on screen of the render before.
  const seen = useRef({ header: headerCity, shown: shown.city });
  useEffect(() => {
    const before = seen.current;
    seen.current = { header: headerCity, shown: shown.city };
    if (!followsHeader) return;
    const next = headerCityStep(before.header, headerCity, before.shown);
    if (!next) return;
    if (cityKeyOf(next.city)) arriveFromClouds();
    onStep(next, "push");
  });

  const showSheet = useCallback((atEnquiry: boolean) => {
    setSheetOpen(true);
    if (!atEnquiry) return;
    trackAnalyticsEvent("explore_enquiry_start", {});
    window.setTimeout(() => {
      document.getElementById("enquiry")?.scrollIntoView({ block: "start" });
    }, 150);
  }, []);

  const label =
    mode === "builder" && projects[0]
      ? translate("canvasLabelBuilder", { builder: projects[0].builderName })
      : translate("canvasLabel", { city: cityName });
  const guest = mode === "guest-city";
  const hint = shownLevel === "city" ? translate(guest ? "hintGuest" : "hint") : null;
  const panelShown =
    panel !== null &&
    panel.slug === shown.project &&
    (shownLevel === "project" || shownLevel === "floors");

  return (
    <div data-slot="explore-stage" className="relative w-full">
      <ExploreWorld
        key={mode}
        projects={projects}
        cityKey={cityKey}
        step={shown}
        onStep={onStep}
        evening={look.evening ?? false}
        showTags={!guest}
        onGuestTap={() => setSignInOpen(true)}
        floors={floors}
        projectBase={projectBase}
        {...(panelShown ? { onEnquire: () => showSheet(true) } : {})}
        label={label}
        hint={hint}
        fallback={fallback}
        className="h-(--explore-stage-h)"
        overlay={
          panelShown && panel ? (
            <ExploreProjectSheet
              name={panel.name}
              locality={panel.locality}
              facts={panel.facts}
              details={panel.details}
              open={sheetOpen}
              onOpenChange={setSheetOpen}
              onShow={showSheet}
            />
          ) : null
        }
      />
      <div
        data-slot="explore-accessible-list"
        className="sr-only focus-within:not-sr-only focus-within:absolute focus-within:inset-x-4 focus-within:top-4 focus-within:bottom-4 focus-within:z-sticky focus-within:overflow-auto focus-within:rounded-md focus-within:bg-surface focus-within:p-4 focus-within:shadow-pop"
      >
        {guest ? (
          <Button variant="secondary" onClick={() => setSignInOpen(true)}>
            {translate("signIn.open")}
          </Button>
        ) : (
          accessibleList
        )}
      </div>
      {guest ? (
        <Sheet open={signInOpen} onOpenChange={setSignInOpen}>
          <SheetContent title={translate("signIn.title")} closeLabel={translate("signIn.close")}>
            <div className="flex flex-col gap-4 p-4">
              <Text tone="muted">{translate("signIn.body", { city: cityName })}</Text>
              {signIn}
            </div>
          </SheetContent>
        </Sheet>
      ) : null}
    </div>
  );
}

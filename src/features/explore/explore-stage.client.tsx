"use client";

import { useTranslations } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Sheet, SheetContent } from "@/components/patterns/sheet";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import type { ActionResult } from "@/types/action";
import { ExploreWorld } from "./explore-world.client";
import { hrefOf, levelOf, parseStep, resolveStep, type ExploreStep } from "./state";
import type { ExploreCityKey, ExploreFloor, ExploreProject } from "./types";

/**
 * ExploreStage: /explore's island (ADR-235). It keeps the 3D world and the address together: every step is pushed
 * as its own address without a page load (so back goes back one step and a step can be shared), the browser's back
 * and forward move the world, and tapping empty ground goes back through the same history when it can. It asks for a
 * project's floors when the project comes into focus. A guest's city ("guest-city") has no names; the first tap opens
 * the inline phone sign-in (ADR-171), after which the page refreshes in place with the real city. A guest's builder
 * world ("builder") going back up to the city loads the guest city as a page.
 */

type ExploreMode = "city" | "builder" | "guest-city";

type ExploreStageProps = {
  mode: ExploreMode;
  projects: ExploreProject[];
  cityKey: ExploreCityKey | null;
  /** The city's key as the address holds it ("chennai"), also for cities without a hand-drawn ground. */
  city: string;
  cityName: string;
  /** Floors already read for the project in the address (a link straight to the floors). */
  initialFloors: { projectId: string; floors: ExploreFloor[] } | null;
  loadFloors: (input: { projectId: string }) => Promise<ActionResult<{ floors: ExploreFloor[] }>>;
  /** The page of a project, without the slug ("/projects"). */
  projectBase: string;
  /** The inline phone sign-in, drawn by the server (only for a guest's city). */
  signIn: ReactNode;
  /** Shown instead of the scene when the device cannot draw it. */
  fallback: ReactNode;
  /** The same builders and projects as links, hidden from sight, for screen readers and the keyboard. */
  accessibleList: ReactNode;
};

export function ExploreStage({
  mode,
  projects,
  cityKey,
  city,
  cityName,
  initialFloors,
  loadFloors,
  projectBase,
  signIn,
  fallback,
  accessibleList,
}: ExploreStageProps) {
  const translate = useTranslations("explore3d");
  const router = useRouter();
  const searchParams = useSearchParams();
  const cameFrom = useRef<string[]>([]);
  const [signInOpen, setSignInOpen] = useState(false);
  const [floorsByProject, setFloorsByProject] = useState<Record<string, ExploreFloor[]>>(() =>
    initialFloors ? { [initialFloors.projectId]: initialFloors.floors } : {},
  );

  const step = useMemo<ExploreStep>(() => {
    const parsed = parseStep((name) => searchParams.get(name));
    const resolved = mode === "guest-city" ? parsed : resolveStep(parsed, projects);
    const base = { ...resolved, city: resolved.city ?? city };
    if (mode === "guest-city")
      return { ...base, pick: null, builder: null, project: null, floors: false };
    return base;
  }, [searchParams, projects, mode, city]);

  const focus = step.project ? projects.find((one) => one.slug === step.project) : undefined;
  const floors = focus ? (floorsByProject[focus.id] ?? null) : null;

  // The floors are asked for as soon as a project is in focus, so they open at once when its tower is tapped.
  useEffect(() => {
    if (!focus || floorsByProject[focus.id]) return;
    let current = true;
    void loadFloors({ projectId: focus.id }).then((result) => {
      if (!current) return;
      setFloorsByProject((known) => ({
        ...known,
        [focus.id]: result.ok ? result.data.floors : [],
      }));
    });
    return () => {
      current = false;
    };
  }, [focus, floorsByProject, loadFloors]);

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

  const onStep = useCallback(
    (next: ExploreStep, how: "push" | "back") => {
      const target = hrefOf(next);
      const level = levelOf(next);
      if (mode === "builder" && (level === "city" || level === "picked")) {
        // A guest's builder world has only that builder's projects: the city is another page.
        router.push(hrefOf({ ...next, pick: null }));
        return;
      }
      const here = `${window.location.pathname}${window.location.search}`;
      if (how === "back" && cameFrom.current.at(-1) === target) {
        cameFrom.current.pop();
        window.history.back();
        return;
      }
      cameFrom.current.push(here);
      window.history.pushState(null, "", target);
    },
    [mode, router],
  );

  const label =
    mode === "builder" && projects[0]
      ? translate("canvasLabelBuilder", { builder: projects[0].builderName })
      : translate("canvasLabel", { city: cityName });
  const guest = mode === "guest-city";
  const hint = levelOf(step) === "city" ? translate(guest ? "hintGuest" : "hint") : null;

  return (
    <div data-slot="explore-stage" className="relative w-full">
      <ExploreWorld
        key={mode}
        projects={projects}
        cityKey={cityKey}
        step={step}
        onStep={onStep}
        showTags={!guest}
        onGuestTap={() => setSignInOpen(true)}
        floors={floors}
        projectBase={projectBase}
        label={label}
        hint={hint}
        fallback={fallback}
        className="h-(--explore-stage-h)"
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

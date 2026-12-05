"use client";

import { Box, Images } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/icon";
import { Link } from "@/components/ui/link";
import { ExploreCanvas, canDraw3d, deviceLevel } from "./explore-canvas.client";
import { planCity } from "./plan/world";
import type { ExploreProject } from "./types";

/**
 * ProjectTurntable: the small live 3D view at the top of a project page (ADR-235, owner approved 4 Dec 2026, only
 * while FLAG_EXPLORE_3D is on). Just that project, turning slowly; a drag turns it (vertical drags still scroll the
 * page, and the wheel is left to the page). "See in 3D" opens /explore at the project; "N photos" goes to the
 * gallery below. It loads only once it is on screen and the page is idle, so it never slows the page; a device that
 * cannot draw 3D, a weak one, or one asking for reduced motion gets the first photo instead.
 * Props: project (the scene's shape of it), exploreHref, photoSrc (the first photo, or null), photoCount.
 */

type ProjectTurntableProps = {
  project: ExploreProject;
  exploreHref: string;
  photoSrc: string | null;
  photoCount: number;
};

/** Radians a second: one turn in about 40 seconds. */
const TURN = 0.16;

let turnCheck: boolean | null = null;

function subscribeToNothing(): () => void {
  return () => {};
}

/** True when this device should get the live view: WebGL, not weak, and no reduced-motion setting. */
function canTurn(): boolean {
  if (turnCheck === null) {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    turnCheck = !reduced && canDraw3d() && deviceLevel() !== "weak";
  }
  return turnCheck;
}

export function ProjectTurntable({
  project,
  exploreHref,
  photoSrc,
  photoCount,
}: ProjectTurntableProps) {
  const translate = useTranslations("explore3d");
  const frame = useRef<HTMLDivElement>(null);
  const [wanted, setWanted] = useState(false);
  const live = useSyncExternalStore<boolean | null>(subscribeToNothing, canTurn, () => null);
  const plan = useMemo(() => planCity([project], null), [project]);
  const view = useMemo(() => ({ projectIds: [project.id], polar: 1.12 }), [project.id]);

  // Starts only when the view is on screen, and then only once the page has nothing else to do.
  useEffect(() => {
    const node = frame.current;
    if (!live || !node || typeof IntersectionObserver === "undefined") return;
    let idle = 0;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      const start = () => setWanted(true);
      idle =
        typeof window.requestIdleCallback === "function"
          ? window.requestIdleCallback(start, { timeout: 1500 })
          : window.setTimeout(start, 300);
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
    };
  }, [live]);

  const photo = photoSrc ? (
    <Image
      src={photoSrc}
      alt=""
      fill
      sizes="(min-width: 1024px) 60vw, 100vw"
      className="object-cover"
    />
  ) : null;

  return (
    <div
      ref={frame}
      data-slot="project-turntable"
      className="relative aspect-video w-full overflow-hidden rounded-lg border border-line bg-canvas-sunken"
    >
      {live && wanted ? (
        <ExploreCanvas
          plan={plan}
          view={view}
          label={translate("turntable.label", { name: project.name })}
          autoTurn={TURN}
          wheel={false}
          fallback={photo}
          className="touch-pan-y"
        />
      ) : (
        photo
      )}
      <Link
        href={exploreHref}
        variant="nav"
        className="absolute top-3 right-3 flex items-center gap-2 rounded-md bg-surface px-3 py-2 shadow-card"
      >
        <Icon icon={Box} size="sm" />
        {translate("seeIn3d")}
      </Link>
      {photoCount > 0 ? (
        <Link
          href="#photos"
          variant="nav"
          className="absolute bottom-3 left-3 flex items-center gap-2 rounded-md bg-surface px-3 py-2 shadow-card"
        >
          <Icon icon={Images} size="sm" />
          {translate("turntable.photos", { count: photoCount })}
        </Link>
      ) : null}
    </div>
  );
}

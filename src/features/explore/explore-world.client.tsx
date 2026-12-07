"use client";

import { useTranslations } from "next-intl";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
  type ReactNode,
} from "react";
import { Link } from "@/components/ui/link";
import { cn } from "@/lib/cn";
import { canDraw3d } from "./explore-canvas.client";
import { floorMarks, floorTower, floorsWithin, givenTopFloor } from "./plan/floors";
import { CITY_GROUNDS } from "./plan/cities";
import { planCity } from "./plan/world";
import { qualityFor, settingsFor, type QualityLevel } from "./quality";
import type { PickInfo } from "./scene/batches";
import type { ExploreEngine, ScreenPoint } from "./scene/engine";
import {
  hrefOf,
  levelOf,
  nextStep,
  sameStep,
  type ExploreLevel,
  type ExploreStep,
  type ExploreTap,
} from "./state";
import type { ExploreCityKey, ExploreFloor, ExploreProject } from "./types";

/**
 * ExploreWorld: the 3D world of /explore (ADR-235) on one canvas, with its floating name tags. It draws the projects
 * it is given, moves the camera to the step it is given (a flight, or a cut under reduced motion) and reports taps as
 * the next step; it holds no address itself (ExploreStage does), so the Design Lab can show any step (without
 * `onStep` it keeps its own step). No buttons over
 * the picture: the tags are real links (keyboard reachable, Enter = tap) placed over their buildings each frame.
 * Props: projects, cityKey (the hand-drawn ground), step (resolved), onStep (a tap's next step; "back" when it went up
 *   a step), showTags (false for a guest's city: no names at all), onGuestTap (a guest's tap in the city), floors (of
 *   the step's project, once read), projectBase (the project pages' address, for Enquire), quality (forced level),
 *   interactive, evening (the address asked for the evening: drawn on strong devices only, and every link keeps it),
 *   label, hint (the first-visit line, or null), fallback (no WebGL or a weak device), overlay.
 */

type ExploreWorldProps = {
  projects: readonly ExploreProject[];
  cityKey: ExploreCityKey | null;
  step: ExploreStep;
  /** Left out (the Design Lab), the world keeps its own step, starting at `step`. */
  onStep?: (next: ExploreStep, how: "push" | "back") => void;
  /** Draw the evening (strong devices only); the tags' links keep it in their addresses. */
  evening?: boolean;
  showTags: boolean;
  onGuestTap?: () => void;
  floors: readonly ExploreFloor[] | null;
  /** The address of the project pages without the slug ("/projects"). */
  projectBase: string;
  /** The focused project's Enquire (the page opens its sheet); without it Enquire is a link to the project page. */
  onEnquire?: () => void;
  quality?: QualityLevel;
  interactive?: boolean;
  /**
   * No slow turn around a project in focus, and no real-looking finish (fixed pictures, such as the Design Lab's, which
   * must come to rest and be photographed quickly).
   */
  still?: boolean;
  /** Starts this many times farther out than the step's own view (Design Lab pictures of the far city and clouds). */
  distance?: number;
  label: string;
  hint: string | null;
  fallback: ReactNode;
  overlay?: ReactNode;
  className?: string;
};

/**
 * The order tags are placed in: a tag placed earlier wins a place a later one would cover. Sponsored and featured
 * builders' tags ("keep") come right after the tag in focus.
 */
const TAG_RANK: Record<string, number> = { strong: 0, keep: 1, normal: 2, muted: 3, area: 4 };

function rankOf(node: HTMLElement): number {
  const tone = node.dataset.tone ?? "";
  if (tone !== "strong" && node.dataset.keep === "1") return TAG_RANK.keep ?? 1;
  return TAG_RANK[tone] ?? 4;
}

/** With more builders than this, the city shows their tags only when the camera comes closer (step 6). */
const FEW_BUILDERS = 6;
/** Builder tags show once the camera is within this share of the whole city's distance. */
const THIN_SHARE = 0.75;
/** From this cloud depth the other cities are offered. */
const CLOUD_LINKS = 0.55;

/** Set when the visitor goes down into another city through the clouds: its world then starts above the clouds. */
let arriving = false;

/**
 * The next step goes to another city through the clouds: the world rises into them while that city is read, and the
 * city's world starts above them and comes down. The clouds links call it, and so does the page when the header's
 * city changes (only for a city with a hand-drawn ground).
 */
export function arriveFromClouds(): void {
  arriving = true;
}

type TagAnchor =
  | { kind: "project"; projectId: string }
  | { kind: "ground"; east: number; south: number }
  | { kind: "floor"; floor: number };

type Tag = {
  key: string;
  anchor: TagAnchor;
  title: string;
  lines: string[];
  /** The next step when the tag is followed; none for a tag that only names (an area, a floor). */
  next: ExploreStep | null;
  tone: "strong" | "normal" | "muted" | "area";
  enquireHref?: string;
  /** Shown at every distance (a sponsored or featured builder's tag, or the one in focus). */
  keep?: boolean;
  /** Hidden while the camera is far out over a city of many builders. */
  thin?: boolean;
};

/** The camera turns slowly around a project in focus, in radians a second. */
const PROJECT_TURN = 0.05;
/** How long the first-visit hint stays before it fades (explore.css), and the browser key that remembers it. */
const HINT_KEY = "fp_explore_hint";
/** The most area names on the city ground. */
const AREA_TAGS = 8;
/** How far below its point an area name moves when a tag covers its usual place, in pixels. */
const AREA_DROP = 4;

let drawCheck: boolean | null = null;
let hintSeen: boolean | null = null;

function subscribeToNothing(): () => void {
  return () => {};
}

function navigatorHints() {
  const info = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  return {
    cores: info.hardwareConcurrency,
    memory: info.deviceMemory,
    touch: window.matchMedia?.("(pointer: coarse)").matches,
    screenWidth: window.innerWidth,
    saveData: info.connection?.saveData,
  };
}

/** True when the device can draw the world: WebGL, and not reporting itself as very weak (≤ 2 cores and ≤ 2 GB). */
function canDrawWorld(): boolean {
  if (drawCheck === null) {
    const hints = typeof navigator === "undefined" ? null : navigatorHints();
    const veryWeak = hints !== null && (hints.cores ?? 4) <= 2 && (hints.memory ?? 4) <= 2;
    drawCheck = canDraw3d() && !veryWeak;
  }
  return drawCheck;
}

/** Whether the first-visit hint was shown before; read once per page, in try/catch (storage may be blocked). */
function readHintSeen(): boolean {
  if (hintSeen === null) {
    try {
      hintSeen = window.localStorage.getItem(HINT_KEY) === "1";
    } catch {
      hintSeen = false;
    }
  }
  return hintSeen;
}

/** True when a project can open its floors: it has towers drawn. */
function hasTowers(project: ExploreProject | undefined): boolean {
  return (
    project !== undefined &&
    project.propertyType !== "villa" &&
    project.propertyType !== "plot" &&
    project.propertyType !== "vacant_land" &&
    project.propertyType !== "co_working"
  );
}

const STATUS_KEY = {
  new_launch: "newLaunch",
  under_construction: "underConstruction",
  ready_to_move: "readyToMove",
} as const;
const TYPE_KEY = {
  apartment: "apartment",
  villa: "villa",
  plot: "plot",
  vacant_land: "vacantLand",
  flat: "flat",
  office: "office",
  co_working: "coWorking",
} as const;

export function ExploreWorld({
  projects,
  cityKey,
  step: givenStep,
  onStep: givenOnStep,
  evening = false,
  showTags,
  onGuestTap,
  floors,
  projectBase,
  onEnquire,
  quality,
  interactive = true,
  still = false,
  distance = 1,
  label,
  hint,
  fallback,
  overlay,
  className,
}: ExploreWorldProps) {
  const translate = useTranslations("explore3d");
  const translateAll = useTranslations();
  const [ownStep, setOwnStep] = useState(givenStep);
  const look = useMemo(() => (evening ? { evening: true } : {}), [evening]);
  const step = givenOnStep ? givenStep : ownStep;
  const onStep = givenOnStep ?? setOwnStep;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<ExploreEngine | null>(null);
  const tagNodes = useRef(new Map<string, { node: HTMLElement; anchor: TagAnchor }>());
  const tagSizes = useRef(new WeakMap<HTMLElement, { width: number; height: number }>());
  const manyBuilders = useRef(false);
  const cloudsRef = useRef<HTMLDivElement>(null);
  const cityLinksRef = useRef<HTMLDivElement>(null);
  const tapRef = useRef<(pick: PickInfo | null) => void>(() => {});
  const stepRef = useRef(step);
  const floorsRef = useRef(floors);
  const levelRef = useRef<ExploreLevel | null>(null);
  /** The step (and whether its floors were known) the camera was last sent to, so a repeat changes nothing. */
  const appliedRef = useRef("");
  const [selection, setSelection] = useState<{ project: string | null; floor: number } | null>(
    null,
  );
  const supported = useSyncExternalStore<boolean | null>(
    subscribeToNothing,
    canDrawWorld,
    () => null,
  );
  const seenBefore = useSyncExternalStore<boolean>(subscribeToNothing, readHintSeen, () => true);

  // The plan is kept while the projects stay the same, even when the page sends them again as a new list (each step
  // re-renders the page on the server), so the scene is never drawn twice for the same city.
  const planKey = useMemo(
    () => `${cityKey ?? ""}|${JSON.stringify(projects)}`,
    [projects, cityKey],
  );
  const [drawn, setDrawn] = useState(() => ({ key: planKey, plan: planCity(projects, cityKey) }));
  if (drawn.key !== planKey) setDrawn({ key: planKey, plan: planCity(projects, cityKey) });
  const plan = drawn.plan;
  const level = levelOf(step);
  const focus = step.project ? projects.find((one) => one.slug === step.project) : undefined;
  const pickedFloor =
    level === "floors" && selection && selection.project === step.project ? selection.floor : null;

  const statusLabel = useCallback(
    (project: ExploreProject) =>
      project.status ? translateAll(`domain.projectCard.status.${STATUS_KEY[project.status]}`) : "",
    [translateAll],
  );
  const typeLabel = useCallback(
    (project: ExploreProject) =>
      project.propertyType
        ? translateAll(`projects.page.propertyType.${TYPE_KEY[project.propertyType]}`)
        : "",
    [translateAll],
  );

  // The tags of this step (plan section 1).
  const tags = useMemo<Tag[]>(() => {
    if (!showTags) return [];
    const list: Tag[] = [];
    const ownBuilder = step.builder ?? step.pick;
    if (level === "city" || level === "picked") {
      for (const area of plan.areas.slice(0, AREA_TAGS)) {
        list.push({
          key: `area-${area.name}`,
          anchor: { kind: "ground", east: area.east, south: area.south },
          title: translate("tag.areaBuilders", { area: area.name, count: area.builders }),
          lines: [],
          next: null,
          tone: "area",
        });
      }
      for (const mark of plan.builders) {
        const picked = mark.builderId === step.pick;
        list.push({
          key: `builder-${mark.builderId}`,
          anchor: { kind: "project", projectId: mark.anchorProjectId },
          title: mark.builderName,
          lines: picked
            ? [mark.areas.slice(0, 3).join(", "), translate("tag.seeProjects")]
            : [translate("tag.projects", { count: mark.projectIds.length })],
          next: picked
            ? { city: step.city, pick: null, builder: mark.builderId, project: null, floors: false }
            : {
                city: step.city,
                pick: mark.builderId,
                builder: null,
                project: null,
                floors: false,
              },
          tone: picked ? "strong" : level === "picked" ? "muted" : "normal",
          keep: mark.sponsored || mark.featured,
          thin: !picked && !mark.sponsored && !mark.featured,
        });
      }
      return list;
    }
    for (const site of plan.sites) {
      if (site.project.builderId !== ownBuilder) continue;
      const project = site.project;
      const inFocus = project.slug === step.project;
      if (inFocus) {
        const lines = [[project.locality, statusLabel(project)].filter(Boolean).join(" · ")];
        if (level === "project" && hasTowers(project)) lines.push(translate("tag.seeFloors"));
        if (level === "floors") lines.push(translate("tag.floorsHint"));
        list.push({
          key: `project-${project.id}`,
          anchor: { kind: "project", projectId: project.id },
          title: project.name,
          lines,
          next: level === "project" && hasTowers(project) ? { ...step, floors: true } : null,
          tone: "strong",
          enquireHref: `${projectBase}/${project.slug}#enquiry`,
        });
      } else {
        list.push({
          key: `project-${project.id}`,
          anchor: { kind: "project", projectId: project.id },
          title: project.name,
          lines: [typeLabel(project)].filter(Boolean),
          next: { ...step, project: project.slug, floors: false },
          tone: level === "builder" ? "normal" : "muted",
        });
      }
    }
    if (level === "floors" && pickedFloor !== null) {
      // The same floors as the slabs: with G + N given, a flat listed above it is left out here too.
      const floor = floorsWithin(floors ?? [], givenTopFloor(focus?.floorCount)).find(
        (one) => one.floor === pickedFloor,
      );
      const lines: string[] = [];
      if (floor && floor.available + floor.hold + floor.sold > 0) {
        lines.push(
          translate("tag.free", {
            free: floor.available,
            total: floor.available + floor.hold + floor.sold,
          }),
        );
        if (floor.bhk.length > 0) lines.push(translate("tag.bhk", { list: floor.bhk.join(", ") }));
        if (floor.areaMinSqft !== null && floor.areaMaxSqft !== null) {
          lines.push(
            floor.areaMinSqft === floor.areaMaxSqft
              ? translate("tag.areaOne", { size: floor.areaMinSqft })
              : translate("tag.area", { min: floor.areaMinSqft, max: floor.areaMaxSqft }),
          );
        }
        if (floor.facings.length > 0)
          lines.push(translate("tag.facing", { list: floor.facings.join(", ") }));
      } else {
        lines.push(translate("tag.noFlats"));
      }
      list.push({
        key: `floor-${pickedFloor}`,
        anchor: { kind: "floor", floor: pickedFloor },
        title: translate("tag.floor", { floor: pickedFloor }),
        lines,
        next: null,
        tone: "strong",
      });
    }
    return list;
  }, [
    showTags,
    level,
    step,
    plan,
    translate,
    statusLabel,
    typeLabel,
    projectBase,
    pickedFloor,
    floors,
    focus,
  ]);

  // Places every tag over its point; called after each drawn frame.
  const placeTags = useCallback(() => {
    const engine = engineRef.current;
    const canvas = canvasRef.current;
    if (!engine || !canvas) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const clouds = engine.clouds;
    // Far out over a city of many builders only the area names, the sponsored and featured builders and the one in
    // focus keep their tags; coming closer shows the rest (plan section 1, "many builders"). In the clouds, all thin.
    const thinOut = clouds > 0 || (manyBuilders.current && engine.distanceShare > THIN_SHARE);
    const cloudLayer = cloudsRef.current;
    if (cloudLayer) {
      const opacity = clouds.toFixed(2);
      if (cloudLayer.style.opacity !== opacity) cloudLayer.style.opacity = opacity;
      const layer = clouds > 0 ? "visible" : "hidden";
      if (cloudLayer.style.visibility !== layer) cloudLayer.style.visibility = layer;
      const offered = clouds >= CLOUD_LINKS ? "visible" : "hidden";
      const links = cityLinksRef.current;
      if (links && links.style.visibility !== offered) links.style.visibility = offered;
    }
    // Tags are placed strongest first; one that would cover a placed tag is hidden, so tags never sit on each other
    // (their links stay whole tap targets). Area names come last, so they never hide a tag, and a tag never sits on
    // an area name (it moves below its point, or hides). Sizes are measured
    // once per set of tags and moves are written only when they change, to keep each frame cheap on phones.
    const placed: { left: number; top: number; right: number; bottom: number }[] = [];
    const entries = [...tagNodes.current.values()].sort(
      (one, other) => rankOf(one.node) - rankOf(other.node),
    );
    for (const { node, anchor } of entries) {
      let point: ScreenPoint | null = null;
      let shown = !(thinOut && node.dataset.thin === "1");
      if (shown) {
        if (anchor.kind === "project") point = engine.screenOfProject(anchor.projectId);
        else if (anchor.kind === "floor") point = engine.screenOfFloor(anchor.floor);
        else point = engine.screenOfGround(anchor.east, anchor.south);
        shown =
          point !== null &&
          point.visible &&
          point.east > -40 &&
          point.east < width + 40 &&
          point.up > 0 &&
          point.up < height + 40;
      }
      // An area name sits above its point, or just below it when a tag is there; it hides only when both are taken.
      let below = false;
      if (shown && point) {
        let size = tagSizes.current.get(node);
        if (!size) {
          size = { width: node.offsetWidth, height: node.offsetHeight };
          tagSizes.current.set(node, size);
        }
        const boxAt = (top: number) => ({
          left: point.east - size.width / 2,
          top,
          right: point.east + size.width / 2,
          bottom: top + size.height,
        });
        const covers = (box: ReturnType<typeof boxAt>) =>
          placed.some(
            (other) =>
              box.left < other.right &&
              box.right > other.left &&
              box.top < other.bottom &&
              box.bottom > other.top,
          );
        const above = boxAt(point.up - size.height);
        const under = boxAt(point.up + AREA_DROP);
        if (!covers(above)) placed.push(above);
        else if (node.dataset.tone === "area" && !covers(under)) {
          below = true;
          placed.push(under);
        } else shown = false;
      }
      const visibility = shown ? "visible" : "hidden";
      if (node.style.visibility !== visibility) node.style.visibility = visibility;
      if (shown && point) {
        const lift = below ? `${AREA_DROP}px` : "-100%";
        const move = `translate3d(${Math.round(point.east)}px, ${Math.round(point.up)}px, 0) translate(-50%, ${lift})`;
        if (node.style.transform !== move) node.style.transform = move;
      }
    }
  }, []);

  const registerTag = useCallback(
    (key: string, anchor: TagAnchor) => (node: HTMLElement | null) => {
      if (node) tagNodes.current.set(key, { node, anchor });
      else tagNodes.current.delete(key);
    },
    [],
  );

  // Moves the camera, the sinking and the floors to a step. Replaced on every render and called through a ref, like
  // the tap handler: the page sends its projects again as a new (equal) list after each step, and a callback that
  // changed with them used to rebuild the engine mid-flight, so the flight froze and ended in a cut.
  const applyRef = useRef<(engine: ExploreEngine, target: ExploreStep, animate: boolean) => void>(
    () => {},
  );
  useEffect(() => {
    applyRef.current = (engine, target, animate) => {
      const targetLevel = levelOf(target);
      const key = `${hrefOf(target)}|${targetLevel === "floors" && floorsRef.current ? "floors" : ""}`;
      if (animate && key === appliedRef.current) return;
      appliedRef.current = key;
      if (animate && arriving && target.city !== null && target.city !== cityKey) {
        // Off to another city: rise into the clouds while its world is read (its new engine then comes down).
        engine.view({ ...engine.current, radius: engine.maxRadius }, true);
        return;
      }
      const previous = levelRef.current;
      levelRef.current = targetLevel;
      engine.setPicked(target.builder ?? target.pick);
      const project = target.project
        ? projects.find((one) => one.slug === target.project)
        : undefined;
      const builderIds = plan.sites
        .filter((site) => site.project.builderId === target.builder)
        .map((site) => site.project.id);
      engine.setAutoTurn(targetLevel === "project" && !still ? PROJECT_TURN : 0);
      if (targetLevel !== "floors") engine.closeFloors();

      if (targetLevel === "city" || (targetLevel === "picked" && previous !== "city")) {
        if (previous !== null || !animate) engine.view(engine.frameOf(plan.bounds, 0), animate);
        return;
      }
      if (targetLevel === "picked") return;
      if (targetLevel === "builder") {
        const box = engine.boxOf(builderIds);
        engine.view(engine.frameOf(box, box.height, { polar: 1.0 }), animate);
        return;
      }
      if (!project) return;
      if (targetLevel === "floors") {
        const site = plan.sites.find((one) => one.project.id === project.id);
        const tower = site ? floorTower(site.plan) : null;
        const known = floorsRef.current;
        if (site && tower && known) {
          const box = engine.openFloors(
            project.id,
            floorMarks(known, tower.floors, givenTopFloor(project.floorCount)),
          );
          if (box) {
            engine.view(engine.frameOf(box, box.height, { polar: 1.2 }), animate);
            return;
          }
        }
      }
      const box = engine.boxOf([project.id]);
      engine.view(engine.frameOf(box, box.height, { polar: 1.1 }), animate);
    };
  });

  // The tap handler is replaced on every render, so it always sees the current step.
  useEffect(() => {
    tapRef.current = (pick) => {
      if (!showTags) {
        onGuestTap?.();
        return;
      }
      if (pick?.part === "floor" && typeof pick.floor === "number") {
        setSelection({ project: step.project, floor: pick.floor });
        return;
      }
      const tap: ExploreTap = pick
        ? {
            kind: "site",
            builderId: pick.builderId,
            projectId: pick.projectId,
            tower: pick.part === "tower",
          }
        : { kind: "ground" };
      const next = nextStep(step, tap, projects, (slug) =>
        hasTowers(projects.find((one) => one.slug === slug)),
      );
      if (!sameStep(next, step)) onStep(next, tap.kind === "ground" ? "back" : "push");
    };
  });

  // The engine: made once per plan (and quality, interactivity, evening, starting distance), after the device is checked;
  // three.js loads only then. A new step never makes a new engine.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!supported || !canvas) return;
    let stopped = false;
    let engine: ExploreEngine | null = null;
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const resize = () => engine?.resize();
    void import("./scene/engine").then(({ ExploreEngine: Engine }) => {
      if (stopped) return;
      engine = new Engine({
        canvas,
        // A still picture (the Design Lab's) keeps the plain look: no real-looking finish (quality.ts).
        quality: settingsFor(quality ?? qualityFor(navigatorHints()), !still),
        tokens: document.documentElement,
        reducedMotion,
        interactive,
        evening,
        onTap: (pick) => tapRef.current(pick),
        onFrame: placeTags,
      });
      engine.setPlan(plan);
      engineRef.current = engine;
      // The ground is dark only when the evening is really drawn (strong devices): the area names turn light then.
      if (engine.evening) canvas.parentElement?.setAttribute("data-evening", "1");
      levelRef.current = null;
      appliedRef.current = "";
      applyRef.current(engine, stepRef.current, false);
      if (arriving) {
        // Down into a city through the clouds: start above them and come down to the city's view.
        arriving = false;
        const target = engine.current;
        engine.view({ ...target, radius: engine.maxRadius }, false);
        engine.view(target, true);
      } else if (distance !== 1) {
        engine.view({ ...engine.current, radius: engine.current.radius * distance }, false);
      }
      window.addEventListener("resize", resize);
    });
    return () => {
      stopped = true;
      window.removeEventListener("resize", resize);
      canvas.parentElement?.removeAttribute("data-evening");
      engine?.dispose();
      engineRef.current = null;
    };
  }, [supported, plan, quality, interactive, evening, placeTags, distance, still]);

  // A new step (or the floors arriving) moves the world there; an unchanged step changes nothing (appliedRef).
  useEffect(() => {
    stepRef.current = step;
    floorsRef.current = floors;
    const engine = engineRef.current;
    if (engine) applyRef.current(engine, step, true);
  }, [step, floors]);

  useEffect(() => {
    engineRef.current?.pickFloor(pickedFloor);
  }, [pickedFloor]);

  // New tags are measured again and placed at once, not on the next moving frame.
  useEffect(() => {
    tagSizes.current = new WeakMap();
    engineRef.current?.invalidate();
  }, [tags]);

  useEffect(() => {
    manyBuilders.current = plan.builders.length > FEW_BUILDERS;
    engineRef.current?.invalidate();
  }, [plan]);

  // The hint is remembered once shown.
  useEffect(() => {
    if (!hint || seenBefore) return;
    try {
      window.localStorage.setItem(HINT_KEY, "1");
    } catch {
      // Storage blocked: the hint simply shows again next time.
    }
  }, [hint, seenBefore]);

  if (supported === false) return <>{fallback}</>;

  const otherCities = Object.values(CITY_GROUNDS).filter((ground) => ground.key !== cityKey);
  const goDown = (key: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    arriveFromClouds();
    onStep({ city: key, pick: null, builder: null, project: null, floors: false }, "push");
  };

  const follow = (tag: Tag) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (!tag.next) return;
    event.preventDefault();
    onStep(tag.next, "push");
  };

  return (
    <div
      data-slot="explore-world"
      data-level={level}
      className={cn("relative size-full overflow-hidden bg-canvas", className)}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        data-slot="explore-canvas"
        className="block size-full touch-none select-none"
      />
      <div aria-hidden={tags.length === 0} className="pointer-events-none absolute inset-0">
        {tags.map((tag) => (
          <div
            key={tag.key}
            ref={registerTag(tag.key, tag.anchor)}
            data-slot="explore-tag"
            data-tone={tag.tone}
            data-keep={tag.keep ? "1" : undefined}
            data-thin={tag.thin ? "1" : undefined}
            className="invisible absolute top-0 left-0 will-change-transform"
          >
            {tag.tone === "area" ? (
              <span className="explore-area-tag block whitespace-nowrap text-overline text-muted">
                {tag.title}
              </span>
            ) : (
              <div
                className={cn(
                  "pointer-events-auto mb-2 flex max-w-60 flex-col gap-1 rounded-md border bg-surface px-3 py-2 text-small shadow-card",
                  tag.tone === "strong" ? "border-primary" : "border-line",
                  tag.tone === "muted" && "opacity-70",
                )}
              >
                {tag.next ? (
                  <Link
                    href={hrefOf(tag.next, look)}
                    variant="nav"
                    className="flex min-h-6 min-w-0 items-center font-semibold"
                    onClick={follow(tag)}
                  >
                    <span className="truncate">{tag.title}</span>
                  </Link>
                ) : (
                  <span className="truncate font-semibold text-ink">{tag.title}</span>
                )}
                {tag.lines.map((line) => (
                  <span key={line} className="text-caption text-muted">
                    {line}
                  </span>
                ))}
                {tag.enquireHref ? (
                  <Link
                    href={tag.enquireHref}
                    className="inline-flex min-h-6 items-center text-caption"
                    {...(onEnquire
                      ? {
                          onClick: (event: MouseEvent<HTMLAnchorElement>) => {
                            event.preventDefault();
                            onEnquire();
                          },
                        }
                      : {})}
                  >
                    {translate("tag.enquire")}
                  </Link>
                ) : null}
              </div>
            )}
          </div>
        ))}
      </div>
      <div
        ref={cloudsRef}
        data-slot="explore-clouds"
        aria-hidden={otherCities.length === 0}
        className="explore-clouds pointer-events-none invisible absolute inset-0 opacity-0"
      >
        {otherCities.length > 0 ? (
          <div
            ref={cityLinksRef}
            className="invisible absolute inset-x-4 top-1/3 flex flex-col items-center gap-3 text-center"
          >
            <p className="text-small font-semibold text-ink">{translate("clouds.hint")}</p>
            {otherCities.map((ground) => (
              <Link
                key={ground.key}
                href={hrefOf(
                  {
                    city: ground.key,
                    pick: null,
                    builder: null,
                    project: null,
                    floors: false,
                  },
                  look,
                )}
                variant="nav"
                onClick={goDown(ground.key)}
                className="pointer-events-auto inline-flex min-h-10 items-center rounded-md bg-surface px-4 py-2 font-semibold shadow-card"
              >
                {translate("clouds.goTo", { city: ground.name })}
              </Link>
            ))}
          </div>
        ) : null}
      </div>
      {focus === undefined && plan.sites.length === 0 && supported ? (
        <p className="absolute inset-x-4 top-1/2 text-center text-body text-muted">
          {translate("empty")}
        </p>
      ) : null}
      {hint && !seenBefore ? (
        <p
          data-slot="explore-hint"
          className="explore-hint pointer-events-none absolute inset-x-4 bottom-4 text-center text-small font-semibold text-ink"
        >
          {hint}
        </p>
      ) : null}
      {overlay}
    </div>
  );
}

"use client";

import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Orbit } from "./camera/orbit";
import type { CityPlan } from "./plan/world";
import { qualityFor, settingsFor, type QualityLevel } from "./quality";
import type { ExploreEngine } from "./scene/engine";

/**
 * ExploreCanvas: one 3D view on a canvas (ADR-234). It checks that the device can draw 3D, loads three.js only then
 * (a separate chunk, so pages without 3D never download it), draws the plan and puts the camera where `view` says.
 * Without WebGL it shows `fallback` instead. Used by the Design Lab now and by /explore and the project page later.
 * Props: plan (what to draw), view (where the camera looks: "all" frames the whole plan, a list of project ids frames
 *   those, an orbit is used as it is), label (what the picture shows, for screen readers), quality (forced level;
 *   left out, worked out from the device), interactive (drag, pinch and wheel; false for a still picture), autoTurn
 *   (radians a second), evening (lit windows and street lights; drawn only at the strong level), finish (the real-looking finish where the
 *   level has it; false keeps the plain look), fallback (shown
 *   without WebGL), className.
 */

export type ExploreView = "all" | { projectIds: string[]; polar?: number } | Orbit;

type ExploreCanvasProps = {
  plan: CityPlan;
  view?: ExploreView;
  label: string;
  quality?: QualityLevel;
  interactive?: boolean;
  autoTurn?: number;
  /** Draw the evening (strong level only; other levels stay in the day). */
  evening?: boolean;
  /**
   * The real-looking finish where the level has it (strong). False keeps the plain look: Design Lab views that do not
   * need it, so the board's picture stays quick.
   */
  finish?: boolean;
  /** False leaves the mouse wheel to the page. */
  wheel?: boolean;
  fallback?: ReactNode;
  className?: string;
};

let drawCheck: boolean | null = null;

/** Nothing to listen to: whether the device can draw 3D does not change while the page is open. */
function subscribeToNothing(): () => void {
  return () => {};
}

/** canDraw3d, asked once per page (it makes a throwaway canvas). */
function canDraw3dOnce(): boolean {
  drawCheck ??= canDraw3d();
  return drawCheck;
}

/** True when the browser can make a WebGL context. */
export function canDraw3d(): boolean {
  if (typeof window === "undefined" || typeof WebGLRenderingContext === "undefined") return false;
  try {
    const probe = document.createElement("canvas");
    return Boolean(probe.getContext("webgl2") ?? probe.getContext("webgl"));
  } catch {
    return false;
  }
}

/** The quality level the device can take, from what the browser tells us. */
export function deviceLevel(): QualityLevel {
  const navigatorInfo = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  return qualityFor({
    cores: navigatorInfo.hardwareConcurrency,
    memory: navigatorInfo.deviceMemory,
    touch: window.matchMedia?.("(pointer: coarse)").matches,
    screenWidth: window.innerWidth,
    saveData: navigatorInfo.connection?.saveData,
  });
}

function ExploreCanvas({
  plan,
  view = "all",
  label,
  quality,
  interactive = true,
  autoTurn = 0,
  evening = false,
  finish = true,
  wheel = true,
  fallback = null,
  className,
}: ExploreCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Unknown (null) while the page is built on the server; the browser answers on its first render.
  const supported = useSyncExternalStore<boolean | null>(
    subscribeToNothing,
    canDraw3dOnce,
    () => null,
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!supported || !canvas) return;
    let engine: ExploreEngine | null = null;
    let stopped = false;
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const resize = () => engine?.resize();
    void import("./scene/engine").then(({ ExploreEngine: Engine }) => {
      if (stopped) return;
      engine = new Engine({
        canvas,
        quality: settingsFor(quality ?? deviceLevel(), finish),
        tokens: document.documentElement,
        reducedMotion,
        interactive,
        autoTurn,
        evening,
        wheel,
      });
      engine.setPlan(plan);
      if (view !== "all") {
        if ("projectIds" in view) {
          const box = engine.boxOf(view.projectIds);
          engine.view(engine.frameOf(box, box.height, { polar: view.polar ?? 1.05 }), false);
        } else {
          engine.view(view, false);
        }
      }
      window.addEventListener("resize", resize);
    });
    return () => {
      stopped = true;
      window.removeEventListener("resize", resize);
      engine?.dispose();
    };
  }, [supported, plan, view, quality, interactive, autoTurn, evening, wheel, finish]);

  if (supported === false) return <>{fallback}</>;
  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={label}
      data-slot="explore-canvas"
      className={cn("block size-full touch-none select-none", className)}
    />
  );
}

export { ExploreCanvas };

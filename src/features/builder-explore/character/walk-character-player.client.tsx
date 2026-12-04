"use client";

/**
 * The two ways the walkthrough's man moves on his own, both drawn by WalkCharacter:
 *
 * - WalkCharacterAuto: plays a state by itself (the Design Lab, and the end of the walk). Walking
 *   loops; turning to the visitor turns, waves twice and then stays facing them (or loops with
 *   `loop`); standing does not move.
 * - WalkCharacterDriven: walks exactly as far as `steps` says, so the walkthrough can tie it to
 *   scrolling. While `steps` changes he walks; when it stops changing he settles into standing
 *   (pose.ts, settleWeight), so he stops when the scrolling stops. With facing "auto" he turns to
 *   the way he is going.
 *
 * Both run on requestAnimationFrame only while there is something to show (on screen, tab visible,
 * not settled) and stay still under prefers-reduced-motion: walking then shows him standing and
 * turning shows him already facing the visitor.
 */
import { useEffect, useRef, useState, type RefObject } from "react";
import { usePrefersReducedMotion } from "@/lib/use-prefers-reduced-motion";
import { MAN, type CharacterLook } from "./look";
import {
  autoFrame,
  drivenFrame,
  settleWeight,
  type CharacterFrame,
  type CharacterState,
  TURN_ONCE_SECONDS,
} from "./pose";
import { WalkCharacter, type Facing } from "./walk-character";

/** True while the element is on screen (always true where IntersectionObserver is missing). */
function useOnScreen(target: RefObject<Element | null>): boolean {
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    const element = target.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry) setOnScreen(entry.isIntersecting);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [target]);
  return onScreen;
}

type CommonProps = {
  facing?: Facing | undefined;
  look?: CharacterLook | undefined;
  label?: string | undefined;
  /** Size it with a height class, e.g. "h-40". */
  className?: string | undefined;
};

export type WalkCharacterAutoProps = CommonProps & {
  state: CharacterState;
  /** Turning to the visitor: repeat side view, turn, wave and turn back (the Design Lab). */
  loop?: boolean | undefined;
  /** Walk cycles per second (one cycle is two steps). */
  cyclesPerSecond?: number | undefined;
};

export function WalkCharacterAuto({
  state,
  loop = false,
  cyclesPerSecond,
  facing,
  look = MAN,
  label,
  className,
}: WalkCharacterAutoProps) {
  const reducedMotion = usePrefersReducedMotion();
  const figure = useRef<SVGSVGElement>(null);
  const onScreen = useOnScreen(figure);
  const [seconds, setSeconds] = useState(0);
  const finished = state === "turnToViewer" && !loop && seconds > TURN_ONCE_SECONDS;
  const animates = !reducedMotion && state !== "standing" && !finished;

  // A new state starts from its beginning.
  const [shownState, setShownState] = useState(state);
  if (shownState !== state) {
    setShownState(state);
    setSeconds(0);
  }

  // `seconds` is kept across pauses (off screen), so he carries on where he was.
  useEffect(() => {
    if (!animates || !onScreen) return;
    let frame = 0;
    let last: number | undefined;
    const tick = (now: number) => {
      const step = last === undefined ? 0 : Math.min(0.1, (now - last) / 1000);
      last = now;
      setSeconds((current) => current + step);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animates, onScreen, state]);

  const frame: CharacterFrame = autoFrame(look.build, state, seconds, {
    reducedMotion,
    loop,
    cyclesPerSecond,
  });
  return (
    <WalkCharacter
      ref={figure}
      frame={frame}
      facing={facing}
      look={look}
      label={label}
      className={className}
    />
  );
}

export type WalkCharacterDrivenProps = Omit<CommonProps, "facing"> & {
  /** Steps walked so far (fractions too). The walkthrough moves this with the scroll. */
  steps: number;
  /** "auto" turns him to the way the steps are going: right when they grow, left when they shrink. */
  facing?: Facing | "auto" | undefined;
};

export function WalkCharacterDriven({
  steps,
  facing = "right",
  look = MAN,
  label,
  className,
}: WalkCharacterDrivenProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [weight, setWeight] = useState(0);
  const [heading, setHeading] = useState<Facing>(facing === "left" ? "left" : "right");
  const [lastSteps, setLastSteps] = useState(steps);
  const movedAt = useRef<number | undefined>(undefined);
  const firstSteps = useRef(steps);

  // Each change of steps is a move: he walks (full weight) and, with facing "auto", turns that way.
  if (lastSteps !== steps) {
    if (facing === "auto") setHeading(steps > lastSteps ? "right" : "left");
    setLastSteps(steps);
    setWeight(1);
  }

  useEffect(() => {
    // Nothing to settle until the steps first change.
    if (reducedMotion || (movedAt.current === undefined && steps === firstSteps.current)) return;
    movedAt.current = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const next = settleWeight(now - (movedAt.current ?? now));
      setWeight(next);
      if (next > 0) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [steps, reducedMotion]);

  const shownFacing = facing === "auto" ? heading : facing;
  return (
    <WalkCharacter
      frame={drivenFrame(look.build, steps, reducedMotion ? 0 : weight)}
      facing={shownFacing}
      look={look}
      label={label}
      className={className}
    />
  );
}

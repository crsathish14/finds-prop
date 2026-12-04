"use client";

import { useId, useState, type ReactNode } from "react";
import {
  FIGURE_BOX,
  MAN,
  sceneHeight,
  stepLength,
  WalkCharacter,
  WalkCharacterAuto,
  WalkCharacterDriven,
} from "@/features/builder-explore";
import { Text } from "@/components/ui/text";
import { Row, Specimen, Stage } from "../frame";

/**
 * The walkthrough's walking man (BUILDER_WALKTHROUGH_PLAN.md section 12, option A): the walk, the
 * walk as still frames, standing, turning to the visitor, facing left, the steps-driven mode with a
 * slider, and his size in a 16:9 scene with the horizon 45 % down. The moving specimens move only
 * in a browser; the still rows are what the pictures show.
 */

/** A floor line under a figure, so the feet can be seen to stay on the ground. */
function Floor({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-end justify-center gap-6 border-b-2 border-line-strong px-4">
      {children}
    </div>
  );
}

export function WalkCharacterWalkDemo() {
  return (
    <Row>
      <Specimen label="Walking (loop)">
        <Floor>
          <WalkCharacterAuto state="walking" className="h-56" />
        </Floor>
      </Specimen>
      <Specimen label="Walking, small">
        <Floor>
          <WalkCharacterAuto state="walking" className="h-24" />
        </Floor>
      </Specimen>
    </Row>
  );
}

const PHASES = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875];

export function WalkCharacterFramesDemo() {
  return (
    <Stage tone="canvas">
      {/* Scrolls sideways on phones, so it can take keyboard focus and has a name. */}
      <div
        role="region"
        aria-label="Walk cycle, eight frames"
        tabIndex={0}
        className="overflow-x-auto rounded-md"
      >
        <div className="flex w-max items-start">
          {PHASES.map((phase) => (
            <div key={phase} className="flex flex-col items-center gap-2">
              <div className="border-b-2 border-line-strong px-1">
                <WalkCharacter state="walking" phase={phase} className="h-36" />
              </div>
              <Text variant="caption" tone="muted">
                Phase {phase.toFixed(3)}
              </Text>
            </div>
          ))}
        </div>
      </div>
    </Stage>
  );
}

export function WalkCharacterStandingDemo() {
  return (
    <Row>
      <Specimen label="Standing, facing right">
        <Floor>
          <WalkCharacter state="standing" className="h-56" />
        </Floor>
      </Specimen>
      <Specimen label="Standing, facing left">
        <Floor>
          <WalkCharacter state="standing" facing="left" className="h-56" />
        </Floor>
      </Specimen>
    </Row>
  );
}

const TURNS = [
  { label: "Side view", turn: 0, wave: 0 },
  { label: "Turning", turn: 0.35, wave: 0 },
  { label: "Turning", turn: 0.65, wave: 0 },
  { label: "Facing the visitor", turn: 1, wave: 0 },
  { label: "Waving", turn: 1, wave: 1 },
];

export function WalkCharacterTurnDemo() {
  return (
    <div className="flex flex-col gap-6">
      <Row>
        <Specimen label="Turn to the visitor and wave (loop)">
          <Floor>
            <WalkCharacterAuto state="turnToViewer" loop className="h-56" />
          </Floor>
        </Specimen>
      </Row>
      <Row className="gap-x-4">
        {TURNS.map((step, index) => (
          <Specimen key={index} label={step.label}>
            <Floor>
              <WalkCharacter
                state="turnToViewer"
                turn={step.turn}
                wave={step.wave}
                className="h-36"
              />
            </Floor>
          </Specimen>
        ))}
      </Row>
    </div>
  );
}

export function WalkCharacterLeftDemo() {
  return (
    <Row>
      <Specimen label="Walking left (loop)">
        <Floor>
          <WalkCharacterAuto state="walking" facing="left" className="h-56" />
        </Floor>
      </Specimen>
      <Specimen label="Walking left, mid-step">
        <Floor>
          <WalkCharacter state="walking" phase={0.125} facing="left" className="h-56" />
        </Floor>
      </Specimen>
    </Row>
  );
}

/** The lane's figure is 6rem tall, so one step moves him this many rem and his feet do not slide. */
const LANE_FIGURE_REM = 6;
const STEP_REM = (stepLength(MAN.build) / FIGURE_BOX.height) * LANE_FIGURE_REM;
const MAX_STEPS = 6;

export function WalkCharacterDrivenDemo() {
  const [steps, setSteps] = useState(0);
  const sliderId = useId();
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <div className="overflow-hidden border-b-2 border-line-strong">
        <div
          className="w-max transition-none"
          style={{ transform: `translateX(${(steps * STEP_REM).toFixed(3)}rem)` }}
        >
          <WalkCharacterDriven steps={steps} facing="auto" className="h-24" />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={sliderId} className="text-small font-semibold">
          Steps walked: {steps.toFixed(2)}
        </label>
        <input
          id={sliderId}
          type="range"
          min={0}
          max={MAX_STEPS}
          step={0.01}
          value={steps}
          onChange={(event) => setSteps(Number(event.target.value))}
          className="w-full accent-primary"
        />
        <Text variant="caption" tone="muted">
          Drag: he walks while the value changes and settles into standing when it stops. Dragging
          back turns him round.
        </Text>
      </div>
    </div>
  );
}

const HORIZON = 0.45;
const FIGURE_SHARE = FIGURE_BOX.height / (MAN.build.ground - MAN.build.crown);
const GROUND_SHARE = MAN.build.ground / FIGURE_BOX.height;

/** A figure placed in the scene with his soles at `feet` (share of the scene's height from the top). */
function SceneFigure({ feet, left }: { feet: number; left: number }) {
  const height = sceneHeight({ feet, horizon: HORIZON }) * FIGURE_SHARE;
  const width = height * (FIGURE_BOX.width / FIGURE_BOX.height) * (9 / 16);
  const top = feet - height * GROUND_SHARE;
  const percent = (value: number) => `${(value * 100).toFixed(2)}%`;
  return (
    <div
      className="absolute"
      style={{
        top: percent(top),
        left: percent(left),
        height: percent(height),
        width: percent(width),
      }}
    >
      <WalkCharacter state="walking" phase={0.25} className="h-full w-full" />
    </div>
  );
}

export function WalkCharacterSceneDemo() {
  return (
    <div className="flex max-w-3xl flex-col gap-2">
      <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-line bg-primary-tint">
        <div
          className="absolute inset-x-0 bottom-0 bg-canvas-sunken"
          style={{ top: `${HORIZON * 100}%` }}
        />
        <div className="absolute inset-x-0 bottom-0 top-2/3 bg-neutral-tint" />
        <div
          className="absolute inset-x-0 border-t-2 border-dashed border-primary"
          style={{ top: `${HORIZON * 100}%` }}
        />
        <Text
          variant="caption"
          tone="inherit"
          className="absolute left-2 font-semibold text-primary"
          style={{ top: `calc(${HORIZON * 100}% - 1.5rem)` }}
        >
          Horizon, 45% down
        </Text>
        <Text variant="caption" tone="ink" className="absolute bottom-1 right-2">
          Floor he walks on (bottom third)
        </Text>
        <SceneFigure feet={0.72} left={0.62} />
        <SceneFigure feet={0.9} left={0.2} />
      </div>
      <Text variant="caption" tone="muted">
        A 16:9 scene drawn from 1.5 m with the horizon 45% down. He is 1.72 m tall, so the horizon
        crosses him at the chin wherever he stands: near the bottom he is about half the
        scene&apos;s height, further back smaller.
      </Text>
    </div>
  );
}

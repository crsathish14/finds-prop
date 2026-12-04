import { describe, expect, it } from "vitest";
import { FIGURE_BOX, MAN } from "../character/look";
import {
  autoFrame,
  cycleLength,
  drivenFrame,
  frameFor,
  frontPose,
  groundLift,
  legJoints,
  mixSidePose,
  phaseForSteps,
  sceneHeight,
  settleWeight,
  SETTLE,
  standPose,
  stepLength,
  turnFrame,
  turnTimeline,
  TURN_LOOP_SECONDS,
  walkPose,
  wrapPhase,
  type SidePose,
} from "../character/pose";

const build = MAN.build;
const PHASES = Array.from({ length: 64 }, (_unused, index) => index / 64);

/** Every number of a side pose, in a fixed order, for comparing two poses. */
const numbers = (pose: SidePose) => [
  ...Object.values(pose.nearLeg),
  ...Object.values(pose.farLeg),
  ...Object.values(pose.nearArm),
  ...Object.values(pose.farArm),
  pose.lean,
];

const expectClose = (actual: number[], expected: number[]) => {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((value, index) => expect(value).toBeCloseTo(expected[index] ?? NaN, 6));
};

describe("wrapPhase", () => {
  it.each([
    [0, 0],
    [0.25, 0.25],
    [1, 0],
    [1.75, 0.75],
    [-0.25, 0.75],
    [-3, 0],
    [Number.NaN, 0],
    [Number.POSITIVE_INFINITY, 0],
  ])("%s wraps to %s", (phase, wrapped) => {
    expect(wrapPhase(phase)).toBeCloseTo(wrapped, 9);
  });
});

describe("the walk cycle", () => {
  it("repeats every cycle", () => {
    for (const phase of [0, 0.2, 0.6]) {
      expectClose(numbers(walkPose(phase + 1)), numbers(walkPose(phase)));
      expectClose(numbers(walkPose(phase - 2)), numbers(walkPose(phase)));
    }
  });

  it("moves the far side half a cycle after the near side", () => {
    for (const phase of PHASES) {
      const now = walkPose(phase);
      const later = walkPose(phase + 0.5);
      expectClose(Object.values(now.farLeg), Object.values(later.nearLeg));
      expectClose(Object.values(now.farArm), Object.values(later.nearArm));
    }
  });

  it("lands the near foot in front at phase 0 and the far foot at phase 0.5", () => {
    const landing = walkPose(0);
    expect(landing.nearLeg.hip).toBeGreaterThan(20);
    expect(landing.farLeg.hip).toBeLessThan(-15);
    expect(landing.nearLeg.pitch).toBeGreaterThan(10);
    const other = walkPose(0.5);
    expect(other.farLeg.hip).toBeGreaterThan(20);
  });

  it("swings each arm against the leg on its own side", () => {
    for (const phase of PHASES) {
      const pose = walkPose(phase);
      if (Math.abs(pose.nearLeg.hip) > 12) {
        expect(Math.sign(pose.nearArm.shoulder)).toBe(-Math.sign(pose.nearLeg.hip));
      }
    }
  });

  it("keeps a sole on the ground and never pushes one through it", () => {
    for (const phase of PHASES) {
      const pose = walkPose(phase);
      const lift = groundLift(build, pose);
      const soles = [legJoints(build, pose.nearLeg), legJoints(build, pose.farLeg)].flatMap(
        (leg) => [leg.heel.down + lift, leg.toe.down + lift],
      );
      expect(Math.max(...soles)).toBeCloseTo(build.ground, 6);
    }
  });

  it("bobs a little, lowest when the legs are spread and highest as they pass", () => {
    const lifts = PHASES.map((phase) => groundLift(build, walkPose(phase)));
    const bob = Math.max(...lifts) - Math.min(...lifts);
    expect(bob).toBeGreaterThan(2);
    expect(bob).toBeLessThan(8);
    expect(groundLift(build, walkPose(0))).toBeGreaterThan(groundLift(build, walkPose(0.25)));
  });

  it("lifts the swinging foot clear of the ground as it passes", () => {
    const passing = walkPose(0.75);
    const swing = legJoints(build, passing.nearLeg);
    const lift = groundLift(build, passing);
    expect(build.ground - (Math.max(swing.heel.down, swing.toe.down) + lift)).toBeGreaterThan(8);
  });

  it("keeps every foot inside the drawing box", () => {
    for (const phase of PHASES) {
      const pose = walkPose(phase);
      const lift = groundLift(build, pose);
      for (const leg of [legJoints(build, pose.nearLeg), legJoints(build, pose.farLeg)]) {
        for (const point of [leg.heel, leg.toe, leg.knee, leg.ankle]) {
          expect(point.across).toBeGreaterThanOrEqual(0);
          expect(point.across).toBeLessThanOrEqual(FIGURE_BOX.width);
          expect(point.down + lift).toBeLessThanOrEqual(FIGURE_BOX.height);
        }
      }
    }
  });

  it("covers about two fifths of his height per step, a stroll", () => {
    const height = build.ground - build.crown;
    expect(stepLength(build)).toBeCloseTo(cycleLength(build) / 2, 9);
    expect(stepLength(build) / height).toBeGreaterThan(0.3);
    expect(stepLength(build) / height).toBeLessThan(0.45);
  });
});

describe("standing and mixing poses", () => {
  it("stands with his feet flat on the ground", () => {
    const pose = standPose();
    expect(pose.nearLeg.pitch).toBe(0);
    expect(pose.farLeg.pitch).toBe(0);
    expect(Math.abs(groundLift(build, pose))).toBeLessThan(0.5);
  });

  it("gives the first pose at 0, the second at 1 and clamps outside", () => {
    const from = standPose();
    const to = walkPose(0.3);
    expectClose(numbers(mixSidePose(from, to, 0)), numbers(from));
    expectClose(numbers(mixSidePose(from, to, 1)), numbers(to));
    expectClose(numbers(mixSidePose(from, to, 2)), numbers(to));
    const half = mixSidePose(from, to, 0.5);
    expect(half.nearLeg.hip).toBeCloseTo((from.nearLeg.hip + to.nearLeg.hip) / 2, 9);
  });
});

describe("steps and settling (the controlled mode)", () => {
  it("makes two steps one whole cycle, fractions and going back included", () => {
    expect(phaseForSteps(0)).toBe(0);
    expect(phaseForSteps(1)).toBeCloseTo(0.5, 9);
    expect(phaseForSteps(2)).toBe(0);
    expect(phaseForSteps(2.5)).toBeCloseTo(0.25, 9);
    expect(phaseForSteps(-1)).toBeCloseTo(0.5, 9);
  });

  it("keeps walking right after a move, then settles to standing", () => {
    expect(settleWeight(0)).toBe(1);
    expect(settleWeight(SETTLE.holdMs)).toBe(1);
    const midway = settleWeight(SETTLE.holdMs + SETTLE.settleMs / 2);
    expect(midway).toBeGreaterThan(0);
    expect(midway).toBeLessThan(1);
    expect(settleWeight(SETTLE.holdMs + SETTLE.settleMs)).toBe(0);
    expect(settleWeight(10_000)).toBe(0);
    expect(settleWeight(Number.NaN)).toBe(1);
  });

  it("draws the walk at the steps when moving and standing when settled", () => {
    const moving = drivenFrame(build, 2.5, 1);
    const settled = drivenFrame(build, 2.5, 0);
    expect(moving.view).toBe("side");
    if (moving.view !== "side" || settled.view !== "side") throw new Error("side view expected");
    expectClose(numbers(moving.pose), numbers(walkPose(0.25)));
    expectClose(numbers(settled.pose), numbers(standPose()));
  });
});

describe("turning to the visitor", () => {
  it("starts in side view, swaps to the front view half way and ends full width", () => {
    expect(turnFrame(build, 0)).toMatchObject({ view: "side", squash: 1 });
    expect(turnFrame(build, 0.49).view).toBe("side");
    expect(turnFrame(build, 0.51).view).toBe("front");
    expect(turnFrame(build, 1)).toMatchObject({ view: "front", squash: 1 });
    expect(turnFrame(build, 0.5).squash).toBeLessThan(0.2);
    expect(turnFrame(build, 0.5).lift).toBeLessThan(0);
    expect(turnFrame(build, 1).lift).toBeCloseTo(0, 9);
  });

  it("raises the near hand to wave and leaves the far arm down", () => {
    const down = frontPose(0);
    const up = frontPose(1);
    expect(up.nearArm.shoulder).toBeGreaterThan(80);
    expect(up.nearArm.shoulder + up.nearArm.elbow).toBeGreaterThan(160);
    expect(up.farArm).toEqual(down.farArm);
    expect(frontPose(1, 1).nearArm.elbow).toBeGreaterThan(frontPose(1, -1).nearArm.elbow);
  });

  it("turns, waves and then stays facing the visitor when played once", () => {
    expect(turnTimeline(0)).toEqual({ turn: 0, wave: 0, wiggle: 0 });
    expect(turnTimeline(0.35).turn).toBeCloseTo(0.5, 9);
    expect(turnTimeline(0.85)).toMatchObject({ turn: 1 });
    expect(turnTimeline(0.85).wave).toBeGreaterThan(0);
    expect(turnTimeline(1.4)).toMatchObject({ turn: 1, wave: 1 });
    expect(turnTimeline(60)).toEqual({ turn: 1, wave: 0, wiggle: 0 });
  });

  it("loops back to side view in the Design Lab", () => {
    expect(turnTimeline(0.5, true)).toEqual({ turn: 0, wave: 0, wiggle: 0 });
    expect(turnTimeline(TURN_LOOP_SECONDS - 0.01, true).turn).toBeLessThan(0.05);
    expect(turnTimeline(TURN_LOOP_SECONDS + 0.5, true)).toEqual(turnTimeline(0.5, true));
  });
});

describe("frames for each state", () => {
  it("draws the state it is given", () => {
    expect(frameFor(build, { state: "standing" }).view).toBe("side");
    expect(frameFor(build, { state: "walking", phase: 0.25 }).view).toBe("side");
    expect(frameFor(build, { state: "turnToViewer" }).view).toBe("front");
    expect(frameFor(build, { state: "turnToViewer", turn: 0 }).view).toBe("side");
  });

  it("walks at the autoplay pace and holds still under reduced motion", () => {
    const walking = autoFrame(build, "walking", 1, { cyclesPerSecond: 0.5 });
    const expected = frameFor(build, { state: "walking", phase: 0.5 });
    expect(walking).toEqual(expected);
    const still = autoFrame(build, "walking", 1, { reducedMotion: true });
    expect(still).toEqual(frameFor(build, { state: "standing" }));
    expect(autoFrame(build, "turnToViewer", 0, { reducedMotion: true })).toEqual(
      frameFor(build, { state: "turnToViewer", turn: 1 }),
    );
    expect(autoFrame(build, "standing", 5)).toEqual(frameFor(build, { state: "standing" }));
  });
});

describe("sceneHeight", () => {
  it("sizes him so the horizon crosses him at camera height", () => {
    const near = sceneHeight({ feet: 0.88 });
    expect(near).toBeCloseTo((0.43 * 1.72) / 1.5, 9);
    // The horizon is 1.5 m up a 1.72 m man wherever he stands.
    for (const feet of [0.7, 0.8, 0.95]) {
      const height = sceneHeight({ feet });
      expect((feet - 0.45) / height).toBeCloseTo(1.5 / 1.72, 9);
    }
  });

  it("is zero at or above the horizon", () => {
    expect(sceneHeight({ feet: 0.45 })).toBe(0);
    expect(sceneHeight({ feet: 0.3 })).toBe(0);
  });
});

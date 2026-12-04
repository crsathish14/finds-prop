/**
 * How a walkthrough character moves: pure functions from time, phase or progress to a pose (the
 * angle of every joint), with no React and no browser. walk-character.tsx turns a frame into the
 * SVG; the player (walk-character-player.client.tsx) only decides which frame to show when.
 *
 * Angles are in degrees and turn the limb counter-clockwise on screen: for a character facing right,
 * a positive hip or shoulder swings the leg or arm forward, a positive knee bends the shin back, a
 * positive elbow bends the forearm forward and a positive pitch lifts the toe. Facing left is the
 * same frame drawn mirrored.
 *
 * One walk cycle (phase 0 to 1) is two steps. At phase 0 the near foot has just landed in front.
 * The feet are kept on the ground by lifting or lowering the whole body (groundLift), which also
 * gives the bob of the walk.
 */
import type { CharacterBuild, Point } from "./look";

export type LegPose = { hip: number; knee: number; pitch: number };
export type ArmPose = { shoulder: number; elbow: number };

/** Side view. "near" is the side facing the visitor, "far" the side behind the body. */
export type SidePose = {
  nearLeg: LegPose;
  farLeg: LegPose;
  nearArm: ArmPose;
  farArm: ArmPose;
  /** Forward lean of the upper body about the hip. */
  lean: number;
};

/** Front view: how far each arm is raised out from the body, and the elbow bend outwards. */
export type FrontPose = { nearArm: ArmPose; farArm: ArmPose };

export type CharacterFrame =
  | { view: "side"; pose: SidePose; lift: number; squash: number }
  | { view: "front"; pose: FrontPose; lift: number; squash: number };

export type CharacterState = "walking" | "standing" | "turnToViewer";

const TAU = Math.PI * 2;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;
/** Slow in, slow out. */
const ease = (value: number) => {
  const clamped = clamp01(value);
  return clamped * clamped * (3 - 2 * clamped);
};

/** Any number to its place in one cycle, 0 (included) to 1 (excluded); negative values wrap too. */
export function wrapPhase(phase: number): number {
  if (!Number.isFinite(phase)) return 0;
  const wrapped = phase - Math.floor(phase);
  return wrapped >= 1 ? 0 : wrapped;
}

/**
 * A smooth closed curve through evenly spaced keys (Catmull-Rom), so the joints never stop dead at a
 * key the way straight lines between keys would.
 */
function sampleLoop(keys: readonly number[], phase: number): number {
  const count = keys.length;
  const position = wrapPhase(phase) * count;
  const index = Math.floor(position);
  const along = position - index;
  const at = (offset: number) => keys[(((index + offset) % count) + count) % count] ?? 0;
  const [p0, p1, p2, p3] = [at(-1), at(0), at(1), at(2)];
  return (
    0.5 *
    (2 * p1 +
      (p2 - p0) * along +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * along * along +
      (3 * p1 - p0 - 3 * p2 + p3) * along * along * along)
  );
}

/**
 * One leg through one cycle, eight keys an eighth of a cycle apart: contact (heel lands in front),
 * down, passing (leg under the body), up, push off, toe off, swing (knee high), reach.
 */
const LEG_KEYS = {
  hip: [24, 18, 7, -6, -18, -16, 6, 22],
  knee: [2, 14, 8, 5, 10, 38, 55, 24],
  pitch: [14, 0, 0, 0, -8, -30, -18, 2],
} as const;

const ARM_SWING = 16;
const WALK_LEAN = 3;

function legAt(phase: number): LegPose {
  return {
    hip: sampleLoop(LEG_KEYS.hip, phase),
    knee: sampleLoop(LEG_KEYS.knee, phase),
    pitch: sampleLoop(LEG_KEYS.pitch, phase),
  };
}

/** The arm swings against the leg on its own side: back while that leg is in front. */
function armAt(phase: number): ArmPose {
  const swing = Math.cos(TAU * phase);
  return { shoulder: -ARM_SWING * swing, elbow: 14 + 5 * (1 - swing) };
}

/** The walk at a point in the cycle. The far side is the near side half a cycle later. */
export function walkPose(phase: number): SidePose {
  const near = wrapPhase(phase);
  const far = wrapPhase(phase + 0.5);
  return {
    nearLeg: legAt(near),
    farLeg: legAt(far),
    nearArm: armAt(near),
    farArm: armAt(far),
    lean: WALK_LEAN,
  };
}

/** Standing still, side view: weight on both feet, arms relaxed. */
export function standPose(): SidePose {
  return {
    nearLeg: { hip: 2, knee: 1, pitch: 0 },
    farLeg: { hip: -2, knee: 1, pitch: 0 },
    nearArm: { shoulder: 2, elbow: 8 },
    farArm: { shoulder: -2, elbow: 8 },
    lean: 0,
  };
}

const mixLeg = (from: LegPose, to: LegPose, amount: number): LegPose => ({
  hip: mix(from.hip, to.hip, amount),
  knee: mix(from.knee, to.knee, amount),
  pitch: mix(from.pitch, to.pitch, amount),
});
const mixArm = (from: ArmPose, to: ArmPose, amount: number): ArmPose => ({
  shoulder: mix(from.shoulder, to.shoulder, amount),
  elbow: mix(from.elbow, to.elbow, amount),
});

/** Part way between two side poses: 0 is `from`, 1 is `to`. */
export function mixSidePose(from: SidePose, to: SidePose, amount: number): SidePose {
  const share = clamp01(amount);
  return {
    nearLeg: mixLeg(from.nearLeg, to.nearLeg, share),
    farLeg: mixLeg(from.farLeg, to.farLeg, share),
    nearArm: mixArm(from.nearArm, to.nearArm, share),
    farArm: mixArm(from.farArm, to.farArm, share),
    lean: mix(from.lean, to.lean, share),
  };
}

/** A limb of `length` hanging from `from`, turned by `degrees` (counter-clockwise on screen). */
function limbEnd(from: Point, length: number, degrees: number): Point {
  const angle = toRadians(degrees);
  return {
    across: from.across + length * Math.sin(angle),
    down: from.down + length * Math.cos(angle),
  };
}

/** A point given in the foot's own frame (from the ankle), turned by the foot's pitch. */
function footPoint(ankle: Point, dx: number, dy: number, pitch: number): Point {
  const angle = toRadians(pitch);
  return {
    across: ankle.across + dx * Math.cos(angle) + dy * Math.sin(angle),
    down: ankle.down - dx * Math.sin(angle) + dy * Math.cos(angle),
  };
}

export type LegJoints = { knee: Point; ankle: Point; heel: Point; toe: Point };

/** Where the knee, ankle and the sole's heel and toe are for a leg pose, before the body is lifted. */
export function legJoints(build: CharacterBuild, leg: LegPose): LegJoints {
  const knee = limbEnd(build.hip, build.thigh, leg.hip);
  const ankle = limbEnd(knee, build.shin, leg.hip - leg.knee);
  return {
    knee,
    ankle,
    heel: footPoint(ankle, -build.heel, build.ankleToSole, leg.pitch),
    toe: footPoint(ankle, build.toe, build.ankleToSole, leg.pitch),
  };
}

/**
 * How far to move the whole body down (positive) or up (negative) so the lowest point of either
 * sole rests exactly on the ground. This is what makes him bob as he walks.
 */
export function groundLift(build: CharacterBuild, pose: SidePose): number {
  const soles = [legJoints(build, pose.nearLeg), legJoints(build, pose.farLeg)].flatMap((leg) => [
    leg.heel.down,
    leg.toe.down,
  ]);
  return build.ground - Math.max(...soles);
}

/** How far he moves forward in one whole cycle (two steps), in drawing units. */
export function cycleLength(build: CharacterBuild): number {
  const landed = legJoints(build, walkPose(0).nearLeg).ankle.across;
  const pushing = legJoints(build, walkPose(0.5).nearLeg).ankle.across;
  return 2 * (landed - pushing);
}

/** One step, half a cycle: move him this far (in drawing units) per step so his feet do not slide. */
export function stepLength(build: CharacterBuild): number {
  return cycleLength(build) / 2;
}

/** Steps taken (any number, fractions too, negative when walking back) to the place in the cycle. */
export function phaseForSteps(steps: number): number {
  return wrapPhase(steps / 2);
}

function sideFrame(build: CharacterBuild, pose: SidePose, squash = 1): CharacterFrame {
  return { view: "side", pose, lift: groundLift(build, pose), squash };
}

/** Front view, arms down by his sides; `wave` (0 to 1) raises the near hand, `wiggle` (-1 to 1) waves it. */
export function frontPose(wave = 0, wiggle = 0): FrontPose {
  const raise = ease(wave);
  return {
    nearArm: { shoulder: mix(6, 96, raise), elbow: mix(2, 82 + 16 * wiggle, raise) },
    farArm: { shoulder: 6, elbow: 2 },
  };
}

const TURN_SQUASH = 0.14;
const TURN_HOP = 3;

/**
 * Turning from side view to face the visitor: `turn` 0 is side view standing, 1 is facing the
 * visitor. The body narrows, swaps to the front drawing at the middle and widens again, with a
 * small hop, which reads as a turn in this flat style.
 */
export function turnFrame(
  build: CharacterBuild,
  turn: number,
  wave = 0,
  wiggle = 0,
): CharacterFrame {
  const progress = clamp01(turn);
  const hop = -TURN_HOP * Math.sin(Math.PI * progress);
  if (progress < 0.5) {
    const squash = mix(1, TURN_SQUASH, ease(progress / 0.5));
    const frame = sideFrame(build, standPose(), squash);
    return { ...frame, lift: frame.lift + hop };
  }
  const squash = mix(TURN_SQUASH, 1, ease((progress - 0.5) / 0.5));
  return { view: "front", pose: frontPose(wave, wiggle), lift: hop, squash };
}

export type FrameInput = {
  state: CharacterState;
  /** Walking: the place in the cycle (0 to 1; any number wraps). */
  phase?: number | undefined;
  /** Turning: 0 side view to 1 facing the visitor. */
  turn?: number | undefined;
  /** Facing the visitor: 0 hand down to 1 raised in a wave. */
  wave?: number | undefined;
  /** While waving: -1 to 1, the hand's side-to-side swing. */
  wiggle?: number | undefined;
};

/** The frame to draw for a state, from explicit values (the controlled mode). */
export function frameFor(build: CharacterBuild, input: FrameInput): CharacterFrame {
  switch (input.state) {
    case "walking":
      return sideFrame(build, walkPose(input.phase ?? 0));
    case "turnToViewer":
      return turnFrame(build, input.turn ?? 1, input.wave ?? 0, input.wiggle ?? 0);
    default:
      return sideFrame(build, standPose());
  }
}

/** Walk cycles per second when he walks on his own (about 1.8 steps a second, an easy stroll). */
const AUTO_CYCLES_PER_SECOND = 0.9;

/** The turn-and-wave timeline in seconds: turn, raise the hand, two waves, hand down. */
const TURN_TIMES = { turn: 0.7, raise: 0.3, wave: 1.6, lower: 0.3 } as const;
const TURN_TOTAL = TURN_TIMES.turn + TURN_TIMES.raise + TURN_TIMES.wave + TURN_TIMES.lower;
/** Played once, the turn and wave are over after this many seconds; nothing moves afterwards. */
export const TURN_ONCE_SECONDS = TURN_TOTAL;
/** In the board's loop: side view before, facing the visitor after, then the turn back. */
const LOOP_TIMES = { before: 1.2, after: 1.2 } as const;
export const TURN_LOOP_SECONDS =
  LOOP_TIMES.before + TURN_TOTAL + LOOP_TIMES.after + TURN_TIMES.turn;

/** The turn, raise, wave and lower `seconds` after the turn begins; afterwards he stays facing the visitor. */
function turnOnce(seconds: number): Required<Pick<FrameInput, "turn" | "wave" | "wiggle">> {
  const { turn, raise, wave } = TURN_TIMES;
  if (seconds < turn) return { turn: seconds / turn, wave: 0, wiggle: 0 };
  let rest = seconds - turn;
  if (rest < raise) return { turn: 1, wave: rest / raise, wiggle: 0 };
  rest -= raise;
  if (rest < wave) return { turn: 1, wave: 1, wiggle: Math.sin((TAU * 2 * rest) / wave) };
  rest -= wave;
  return { turn: 1, wave: 1 - clamp01(rest / TURN_TIMES.lower), wiggle: 0 };
}

/**
 * Turning to the visitor over time. Once: turn, wave twice, lower the hand, then stay facing the
 * visitor. Looping (the Design Lab): stand in side view, do the above, face the visitor a while, turn back.
 */
export function turnTimeline(
  seconds: number,
  loop = false,
): Required<Pick<FrameInput, "turn" | "wave" | "wiggle">> {
  const time = Math.max(0, seconds);
  if (!loop) return turnOnce(time);
  const inLoop = time % TURN_LOOP_SECONDS;
  if (inLoop < LOOP_TIMES.before) return { turn: 0, wave: 0, wiggle: 0 };
  const inTurn = inLoop - LOOP_TIMES.before;
  if (inTurn < TURN_TOTAL + LOOP_TIMES.after) return turnOnce(inTurn);
  const back = inTurn - TURN_TOTAL - LOOP_TIMES.after;
  return { turn: 1 - clamp01(back / TURN_TIMES.turn), wave: 0, wiggle: 0 };
}

/**
 * The frame for a state `seconds` after it began, when he plays on his own (the autoplay mode).
 * Standing does not move. With reduced motion nothing moves: walking shows him standing and turning
 * shows him already facing the visitor.
 */
export function autoFrame(
  build: CharacterBuild,
  state: CharacterState,
  seconds: number,
  options: {
    reducedMotion?: boolean | undefined;
    loop?: boolean | undefined;
    cyclesPerSecond?: number | undefined;
  } = {},
): CharacterFrame {
  const { reducedMotion = false, loop = false, cyclesPerSecond = AUTO_CYCLES_PER_SECOND } = options;
  if (state === "walking") {
    return reducedMotion
      ? frameFor(build, { state: "standing" })
      : frameFor(build, { state, phase: seconds * cyclesPerSecond });
  }
  if (state === "turnToViewer") {
    return reducedMotion
      ? frameFor(build, { state, turn: 1 })
      : frameFor(build, { state, ...turnTimeline(seconds, loop) });
  }
  return frameFor(build, { state: "standing" });
}

/** After the last move, how long he keeps walking at full stride and how long he takes to settle. */
export const SETTLE = { holdMs: 120, settleMs: 260 } as const;

/**
 * How much of the walk to show `msSinceMove` after the steps last changed: 1 while moving, easing to
 * 0 (standing) once the moves stop. This is what makes him stop when scrolling stops.
 */
export function settleWeight(msSinceMove: number): number {
  if (!Number.isFinite(msSinceMove) || msSinceMove <= SETTLE.holdMs) return 1;
  return 1 - ease((msSinceMove - SETTLE.holdMs) / SETTLE.settleMs);
}

/** The frame for the steps-driven mode: the walk at `steps`, blended towards standing by `weight`. */
export function drivenFrame(build: CharacterBuild, steps: number, weight: number): CharacterFrame {
  return sideFrame(build, mixSidePose(standPose(), walkPose(phaseForSteps(steps)), weight));
}

/**
 * How tall the figure should be, as a share of the scene's height, when his soles are at `feet`
 * (0 top, 1 bottom) in a scene drawn from `cameraHeight` metres with the horizon at `horizon`. Every
 * point at camera height sits on the horizon, so he is sized for the horizon to cross him at that
 * height wherever he stands (plan section 4: camera 1.5 m, horizon 45 % down).
 */
export function sceneHeight({
  feet,
  horizon = 0.45,
  cameraHeight = 1.5,
  personHeight = 1.72,
}: {
  feet: number;
  horizon?: number;
  cameraHeight?: number;
  personHeight?: number;
}): number {
  const belowHorizon = Math.max(0, feet - horizon);
  return (belowHorizon * personHeight) / cameraHeight;
}

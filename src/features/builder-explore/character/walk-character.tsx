/**
 * WalkCharacter: the walkthrough's man drawn as an SVG cut-out (plan section 12, option A): head,
 * hair, body, upper and lower arms and legs and feet are separate parts, each turned about its joint
 * by the frame from pose.ts. Flat 2.5D style, soft colours and thin soft outlines; the colours are in
 * src/styles/walk-character.css (`.wc`, per look with `data-look`). Features may not import styles
 * (R-FE-03), so every route that shows him imports that file: `import "@/styles/walk-character.css"`
 * (today the Design Lab's Explore board).
 *
 * This is the controlled, server-safe form: it draws exactly the state, phase, turn and wave it is
 * given and never moves on its own. WalkCharacterAuto and WalkCharacterDriven
 * (walk-character-player.client.tsx) animate it.
 *
 * Size: the SVG fills the height of its box and keeps its shape (pass a height class). Accessibility:
 * decoration by default (aria-hidden); give `label` when the figure itself carries meaning.
 */
import type { ReactNode, Ref } from "react";
import { cn } from "@/lib/cn";
import { FIGURE_BOX, MAN, type CharacterBuild, type CharacterLook } from "./look";
import {
  frameFor,
  type ArmPose,
  type CharacterFrame,
  type CharacterState,
  type FrontPose,
  type LegPose,
  type SidePose,
} from "./pose";

export type Facing = "left" | "right";

/* SVG path and transform strings are built by the helpers below, outside the markup. */

const rounded = (value: number) => Math.round(value * 100) / 100;
const rotate = (degrees: number, pointX: number, pointY: number) =>
  `rotate(${rounded(degrees)} ${rounded(pointX)} ${rounded(pointY)})`;
const moveDown = (amount: number) => `translate(0 ${rounded(amount)})`;
const MIRROR = `translate(${FIGURE_BOX.width} 0) scale(-1 1)`;

/** A rounded, tapering limb down the line x = `centre` from `top` to `bottom`, with those widths there. */
function capsule(
  centre: number,
  top: number,
  bottom: number,
  topWidth: number,
  bottomWidth: number,
) {
  const upper = topWidth / 2;
  const lower = bottomWidth / 2;
  return [
    `M${rounded(centre - upper)} ${rounded(top)}`,
    `A${rounded(upper)} ${rounded(upper)} 0 0 1 ${rounded(centre + upper)} ${rounded(top)}`,
    `L${rounded(centre + lower)} ${rounded(bottom)}`,
    `A${rounded(lower)} ${rounded(lower)} 0 0 1 ${rounded(centre - lower)} ${rounded(bottom)}Z`,
  ].join(" ");
}

/** A loafer in side view, toe forward, from the heel and toe ends, the ankle and the sole line. */
function sideShoePath(centre: number, heel: number, toe: number, ankle: number, sole: number) {
  return `M${heel - 0.5} ${ankle + 1} C${heel - 0.5} ${ankle - 1.5} ${heel + 2} ${ankle - 2.5} ${centre} ${ankle - 2.5} L${centre + 6} ${ankle - 1.5} C${centre + 12} ${ankle - 1} ${toe - 1} ${ankle + 1} ${toe + 0.5} ${ankle + 4} C${toe + 1} ${sole - 1} ${toe} ${sole} ${toe - 2} ${sole} L${heel + 1} ${sole} C${heel - 0.2} ${sole} ${heel - 0.5} ${sole - 1} ${heel - 0.5} ${sole - 2.5}Z`;
}

function sideSolePath(heel: number, toe: number, sole: number) {
  return `M${heel - 0.4} ${sole - 2} L${toe + 0.8} ${sole - 2} C${toe + 0.5} ${sole - 0.6} ${toe - 0.5} ${sole} ${toe - 2} ${sole} L${heel + 1} ${sole} C${heel} ${sole} ${heel - 0.4} ${sole - 0.8} ${heel - 0.4} ${sole - 2}Z`;
}

/** A closed, relaxed hand in side view, knuckles forward, hanging from the wrist. */
function sideHandPath(centre: number, wrist: number) {
  return `M${centre - 4.5} ${wrist - 3} C${centre - 5} ${wrist + 3} ${centre - 3} ${wrist + 8} ${centre + 1} ${wrist + 8} C${centre + 4.5} ${wrist + 8} ${centre + 5.5} ${wrist + 4} ${centre + 5} ${wrist - 1} C${centre + 5} ${wrist - 2.5} ${centre + 4.5} ${wrist - 3.5} ${centre + 3} ${wrist - 4} L${centre - 3} ${wrist - 4}Z`;
}

/** A hand seen from the front, hanging from the wrist. */
function frontHandPath(centre: number, wrist: number) {
  return `M${centre - 4.6} ${wrist - 3} C${centre - 5.2} ${wrist + 3} ${centre - 3} ${wrist + 8} ${centre} ${wrist + 8} C${centre + 3} ${wrist + 8} ${centre + 5.2} ${wrist + 3} ${centre + 4.6} ${wrist - 3} L${centre + 3} ${wrist - 4} L${centre - 3} ${wrist - 4}Z`;
}

/** The watch strap just above the wrist. */
function watchPath(centre: number, wrist: number) {
  return `M${centre - 4.2} ${wrist - 6} L${centre + 4.2} ${wrist - 6} L${centre + 4.1} ${wrist - 3} L${centre - 4.1} ${wrist - 3}Z`;
}

/** The rolled-up cuff of the sleeve, just above the elbow. */
function cuffPath(centre: number, elbow: number) {
  return `M${centre - 6.2} ${elbow - 8} L${centre + 6.2} ${elbow - 8} L${centre + 6} ${elbow - 1.5} Q${centre} ${elbow} ${centre - 6} ${elbow - 1.5}Z`;
}

/* ---------- Side view ---------- */

function SideLeg({ build, leg, far }: { build: CharacterBuild; leg: LegPose; far?: boolean }) {
  const { across: hipX, down: hipY } = build.hip;
  const knee = hipY + build.thigh;
  const ankle = knee + build.shin;
  const sole = ankle + build.ankleToSole;
  const heel = hipX - build.heel;
  const toe = hipX + build.toe;
  const ankleTurn = -(leg.pitch - leg.hip + leg.knee);
  return (
    <g className={cn("wc-leg", far && "wc-far")} transform={rotate(-leg.hip, hipX, hipY)}>
      <g transform={rotate(leg.knee, hipX, knee)}>
        <path className="wc-trousers" d={capsule(hipX, knee - 2, ankle - 2, 15, 12.5)} />
        <g transform={rotate(ankleTurn, hipX, ankle)}>
          <path className="wc-shoe" d={sideShoePath(hipX, heel, toe, ankle, sole)} />
          <path className="wc-sole" d={sideSolePath(heel, toe, sole)} />
        </g>
      </g>
      <path className="wc-trousers" d={capsule(hipX, hipY, knee + 2, 19, 15)} />
    </g>
  );
}

/** A hand seen from the side, closed and relaxed, its knuckles forward. */
function SideHand({ centre, wrist }: { centre: number; wrist: number }) {
  return (
    <>
      <path className="wc-skin" d={sideHandPath(centre, wrist)} />
      <ellipse
        className="wc-skin"
        cx={centre + 4.6}
        cy={wrist + 1.5}
        rx={1.9}
        ry={3.4}
        transform={rotate(-18, centre + 4.6, wrist + 1.5)}
      />
    </>
  );
}

function SideArm({
  build,
  look,
  arm,
  far,
}: {
  build: CharacterBuild;
  look: CharacterLook;
  arm: ArmPose;
  far?: boolean;
}) {
  const { across: shoulderX, down: shoulderY } = build.shoulder;
  const elbow = shoulderY + build.upperArm;
  const wrist = elbow + build.forearm;
  return (
    <g
      className={cn("wc-arm", far && "wc-far")}
      transform={rotate(-arm.shoulder, shoulderX, shoulderY)}
    >
      <g transform={rotate(-arm.elbow, shoulderX, elbow)}>
        <path className="wc-skin" d={capsule(shoulderX, elbow - 2, wrist - 1, 9.5, 8)} />
        {look.outfit.watch && !far ? (
          <path className="wc-watch" d={watchPath(shoulderX, wrist)} />
        ) : null}
        <SideHand centre={shoulderX} wrist={wrist} />
      </g>
      <path className="wc-shirt" d={capsule(shoulderX, shoulderY, elbow - 3, 13, 11.5)} />
      <path className="wc-shirt-shade" d={cuffPath(shoulderX, elbow)} />
    </g>
  );
}

/** The head is drawn a touch larger than life, which reads as friendlier. */
const HEAD_SCALE = "translate(62 48) scale(1.06) translate(-62 -48)";
const FRONT_HEAD_SCALE = "translate(60 48) scale(1.06) translate(-60 -48)";

function SideHead({ look }: { look: CharacterLook }) {
  const beard = look.outfit.facialHair === "short-beard";
  return (
    <g className="wc-head" transform={HEAD_SCALE}>
      <path
        className="wc-skin"
        d="M50.5 33C50.5 21.5 57.5 14.5 66 14.5C74.5 14.5 79.5 20 79.5 27.5L80.2 32C82.4 34.2 83.2 36.4 81.2 37.8L80.4 38.6C80.6 40.5 80.4 43 79.4 45C78.2 49.4 75 52 70 52C64 52 58.5 49.5 55.5 45.5C52 42 50.5 38 50.5 33Z"
      />
      <ellipse className="wc-blush" cx={71.5} cy={38.5} rx={3} ry={2} />
      {beard ? (
        <>
          <path
            className="wc-beard"
            d="M60.4 38.5C60.8 43.5 63.5 48 68.5 50C72.5 51.4 76.8 50 78.6 46.4L79.3 44.6C77.8 45.8 75.6 46.2 73.6 45.4C70.4 44.4 66.8 43.6 63.8 40.4Z"
          />
          <path
            className="wc-moustache"
            d="M75.2 41.6C76.8 40.7 79 40.6 80.4 41.4C79.6 42.6 77 43 75.2 42.4Z"
          />
        </>
      ) : null}
      <path className="wc-mouth-line" d="M76.4 43.9Q78.2 44.9 79.6 43.6" />
      <path
        className="wc-hair"
        d="M49 39C46.5 27 52 13.5 64.5 12.5C73 12 79.8 16 80.4 22.5C77.5 21.2 73.5 21 70.5 22.8C67 24.6 63.2 26.5 61.5 30L60.6 38.5C58 40.5 54.5 42.5 51.5 43.5C50 42.5 49.4 41 49 39Z"
      />
      <path className="wc-hair-line" d="M57 18.5C62 15.8 69 15.4 75 17.6" />
      <ellipse className="wc-skin" cx={57.5} cy={36} rx={3.4} ry={4.8} />
      <path className="wc-skin-line" d="M57.6 33.6Q55.8 36 57.6 38.4" />
      <ellipse className="wc-eye" cx={73.8} cy={31.2} rx={1.5} ry={2} />
      <circle className="wc-glint" cx={74.2} cy={30.6} r={0.45} />
      <path className="wc-brow" d="M70.8 27.2Q73.8 25.8 77.2 27" />
      <path className="wc-skin-line" d="M79.2 37.5Q80.2 38.3 80.8 37.7" />
    </g>
  );
}

function SideBody({ look }: { look: CharacterLook }) {
  return (
    <>
      <path className="wc-skin" d="M58 44L66 44L66.5 61L57.5 61Z" />
      <path
        className="wc-shirt"
        d="M49 109C46 96 45 80 48 68C50 62 55 59 61 58.5L66 58.5C70 60 74 66 75 76C76 88 74 98 72.5 109Z"
      />
      <path className="wc-shirt-line" d="M73.6 69C74.2 84 73.2 97 72.2 107" />
      <path className="wc-shirt-shade" d="M58.5 58.6L66.4 58.3L69 62.8L63 61.8Z" />
      <SideHead look={look} />
    </>
  );
}

/** The seat of the trousers and the belt, drawn over the tops of both thighs. */
function SideHips() {
  return (
    <>
      <path
        className="wc-trousers wc-flat"
        d="M47 107C46 116 48 124 56 125.5L66 125.5C72 124.5 74 118 73 107Z"
      />
      <path className="wc-trousers-line" d="M47 107C46 116 48 124 56 125.5" />
      <path className="wc-belt" d="M47.3 105.5L72.8 105.5L72.6 110.5L47.5 110.5Z" />
      <path className="wc-buckle" d="M69.2 105.2L73.2 105.2L73 110.8L69 110.8Z" />
    </>
  );
}

function SideFigure({ look, pose, lift }: { look: CharacterLook; pose: SidePose; lift: number }) {
  const { build } = look;
  const lean = rotate(-pose.lean, build.hip.across, build.hip.down);
  return (
    <g transform={moveDown(lift)}>
      <g transform={lean}>
        <SideArm build={build} look={look} arm={pose.farArm} far />
      </g>
      <SideLeg build={build} leg={pose.farLeg} far />
      <SideLeg build={build} leg={pose.nearLeg} />
      <g transform={lean}>
        <SideBody look={look} />
      </g>
      <SideHips />
      <g transform={lean}>
        <SideArm build={build} look={look} arm={pose.nearArm} />
      </g>
    </g>
  );
}

/* ---------- Front view (facing the visitor) ---------- */

/** One arm seen from the front on the visitor's left; the other is drawn mirrored. */
function FrontArm({
  build,
  look,
  arm,
  watch,
}: {
  build: CharacterBuild;
  look: CharacterLook;
  arm: ArmPose;
  watch: boolean;
}) {
  const { across: shoulderX, down: shoulderY } = build.frontShoulder;
  const elbow = shoulderY + build.upperArm;
  const wrist = elbow + build.forearm;
  return (
    <g className="wc-arm" transform={rotate(arm.shoulder, shoulderX, shoulderY)}>
      <g transform={rotate(arm.elbow, shoulderX, elbow)}>
        <path className="wc-skin" d={capsule(shoulderX, elbow - 2, wrist - 1, 9.5, 8)} />
        {watch && look.outfit.watch ? (
          <path className="wc-watch" d={watchPath(shoulderX, wrist)} />
        ) : null}
        <path className="wc-skin" d={frontHandPath(shoulderX, wrist)} />
      </g>
      <path className="wc-shirt" d={capsule(shoulderX, shoulderY, elbow - 3, 13, 11.5)} />
      <path className="wc-shirt-shade" d={cuffPath(shoulderX, elbow)} />
    </g>
  );
}

function FrontHead({ look }: { look: CharacterLook }) {
  const beard = look.outfit.facialHair === "short-beard";
  return (
    <g className="wc-head" transform={FRONT_HEAD_SCALE}>
      <ellipse className="wc-skin" cx={45.8} cy={35} rx={2.8} ry={4.6} />
      <ellipse className="wc-skin" cx={74.2} cy={35} rx={2.8} ry={4.6} />
      <path
        className="wc-skin"
        d="M46.5 32C46.5 21 52.5 15 60 15C67.5 15 73.5 21 73.5 32C73.5 40 72 46 68.5 49.5C66 51.8 63 52.5 60 52.5C57 52.5 54 51.8 51.5 49.5C48 46 46.5 40 46.5 32Z"
      />
      <ellipse className="wc-blush" cx={51.5} cy={39.5} rx={2.8} ry={1.8} />
      <ellipse className="wc-blush" cx={68.5} cy={39.5} rx={2.8} ry={1.8} />
      {beard ? (
        <>
          <path
            className="wc-beard"
            d="M47.6 36.5C48 44 52 51 60 52.8C68 51 72 44 72.4 36.5C71 41.5 69.5 44.5 67 45.6C64.5 44.2 62.5 43.8 60 44.2C57.5 43.8 55.5 44.2 53 45.6C50.5 44.5 49 41.5 47.6 36.5Z"
          />
          <path
            className="wc-moustache"
            d="M54.8 44.2C57 42.4 59 42.6 60 43.4C61 42.6 63 42.4 65.2 44.2C63 45.2 61.5 45 60 44.6C58.5 45 57 45.2 54.8 44.2Z"
          />
        </>
      ) : null}
      <path className="wc-mouth" d="M56.4 46.6Q60 50.4 63.6 46.6Q60 47.9 56.4 46.6Z" />
      <path
        className="wc-hair"
        d="M45.6 34C44 21 50.5 11.5 60.5 11.5C70 11.5 76.2 20 74.4 34C73.6 29 72.8 25.5 70.6 23C66.5 25.8 59 25.4 53.2 21.4C50.6 24.6 48.4 28.6 47.6 34Z"
      />
      <path className="wc-hair-line" d="M53.2 21.4C55.6 17.6 58.8 15.4 62 14.6" />
      <path className="wc-brow" d="M50.8 28.2Q53.8 26.8 56.6 28" />
      <path className="wc-brow" d="M63.4 28Q66.2 26.8 69.2 28.2" />
      <ellipse className="wc-eye" cx={53.8} cy={32.5} rx={1.5} ry={2} />
      <ellipse className="wc-eye" cx={66.2} cy={32.5} rx={1.5} ry={2} />
      <circle className="wc-glint" cx={54.2} cy={31.9} r={0.45} />
      <circle className="wc-glint" cx={66.6} cy={31.9} r={0.45} />
      <path className="wc-skin-line" d="M59.4 34.5Q58.6 38.5 60.8 39" />
    </g>
  );
}

/** A loafer seen from the front, on the visitor's left; the other is its mirror. */
const FRONT_SHOE =
  "M44.5 213C44.5 208.5 48 206.5 52 206.5C56 206.5 58.5 208.5 58.5 212.5C58.5 215 57 216 54.5 216L47.5 216C45.5 216 44.5 215.5 44.5 213Z";

function FrontFigure({ look, pose, lift }: { look: CharacterLook; pose: FrontPose; lift: number }) {
  const { build } = look;
  return (
    <g transform={moveDown(lift)}>
      <path className="wc-trousers" d={capsule(52.5, 114, 207, 15, 12.5)} />
      <path className="wc-trousers" d={capsule(67.5, 114, 207, 15, 12.5)} />
      <path className="wc-shoe" d={FRONT_SHOE} />
      <path className="wc-shoe" d={FRONT_SHOE} transform={MIRROR} />
      <path className="wc-trousers wc-flat" d="M44 107L76 107L77 121C72 126 48 126 43 121Z" />
      <path className="wc-trousers-line" d="M60 112L60 124" />
      <path className="wc-skin" d="M55.5 44L64.5 44L64.5 60L55.5 60Z" />
      <path
        className="wc-shirt"
        d="M41 66C41 61.5 46 59 51 58.5L69 58.5C74 59 79 61.5 79 66L77.5 90C77 97 76.5 102 76 108L44 108C43.5 102 43 97 42.5 90Z"
      />
      <path className="wc-skin" d="M54 58L60 64.5L66 58Z" />
      <path className="wc-shirt-shade" d="M53.5 57.5L60 63.5L55.5 66.5L51.5 59.5Z" />
      <path className="wc-shirt-shade" d="M66.5 57.5L60 63.5L64.5 66.5L68.5 59.5Z" />
      <path className="wc-shirt-line" d="M60 64L60 106" />
      <path className="wc-shirt-line" d="M64.5 72.5L70.5 72.5L70.5 78.5Q67.5 80 64.5 78.5Z" />
      <circle className="wc-button" cx={60} cy={74} r={0.9} />
      <circle className="wc-button" cx={60} cy={85} r={0.9} />
      <circle className="wc-button" cx={60} cy={96} r={0.9} />
      <path className="wc-belt" d="M43.8 105L76.2 105L76.4 110L43.6 110Z" />
      <path className="wc-buckle" d="M57.5 104.6L62.5 104.6L62.5 110.4L57.5 110.4Z" />
      <g transform={MIRROR}>
        <FrontArm build={build} look={look} arm={pose.farArm} watch />
      </g>
      <FrontArm build={build} look={look} arm={pose.nearArm} watch={false} />
      <FrontHead look={look} />
    </g>
  );
}

/* ---------- The figure ---------- */

export type WalkCharacterProps = {
  /** What he is doing. Default standing. */
  state?: CharacterState;
  /** Walking: the place in the walk cycle (0 to 1, one cycle is two steps; any number wraps). */
  phase?: number | undefined;
  /** Turning to the visitor: 0 side view to 1 facing the visitor. Default 1. */
  turn?: number | undefined;
  /** Facing the visitor: 0 hand down to 1 raised in a wave. */
  wave?: number | undefined;
  /** Which way he faces in side view. Default right. */
  facing?: Facing | undefined;
  /** Who is drawn. Default the man. */
  look?: CharacterLook | undefined;
  /** A frame computed elsewhere (the players); overrides state, phase, turn and wave. */
  frame?: CharacterFrame | undefined;
  /** Say what the figure means when it is not decoration; otherwise it is hidden from screen readers. */
  label?: string | undefined;
  /** Size it with a height class, e.g. "h-40". */
  className?: string | undefined;
  /** Extra SVG drawn under him, in his own units (e.g. a guide line). */
  children?: ReactNode;
  ref?: Ref<SVGSVGElement>;
};

export function WalkCharacter({
  state = "standing",
  phase,
  turn,
  wave,
  facing = "right",
  look = MAN,
  frame,
  label,
  className,
  children,
  ref,
}: WalkCharacterProps) {
  const shown = frame ?? frameFor(look.build, { state, phase, turn, wave });
  const centre = FIGURE_BOX.width / 2;
  const squash = `translate(${centre} 0) scale(${rounded(shown.squash)} 1) translate(${-centre} 0)`;
  const mirror = facing === "left" ? MIRROR : undefined;
  const lifted = Math.max(0, -shown.lift);
  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${FIGURE_BOX.width} ${FIGURE_BOX.height}`}
      className={cn("wc", className)}
      data-look={look.id}
      data-view={shown.view}
      data-facing={facing}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      focusable="false"
    >
      {children}
      <ellipse
        className="wc-shadow"
        cx={centre}
        cy={look.build.ground + 0.5}
        rx={rounded(24 - lifted)}
        ry={3}
      />
      <g transform={mirror}>
        <g transform={squash}>
          {shown.view === "side" ? (
            <SideFigure look={look} pose={shown.pose} lift={shown.lift} />
          ) : (
            <FrontFigure look={look} pose={shown.pose} lift={shown.lift} />
          )}
        </g>
      </g>
    </svg>
  );
}

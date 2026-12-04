/**
 * WalkCharacter: the walkthrough's man drawn as an SVG cut-out (plan section 12, option A): head,
 * hair, body, upper and lower arms and legs and feet are separate parts, each turned about its joint
 * by the frame from pose.ts.
 *
 * Style: detailed comic (owner, 4 Dec 2026). The rules (outline width and colour, one hard shadow
 * tone per part, light from the top left, no gradients) are written at the top of
 * src/styles/walk-character.css, which also holds the colours (`.wc`, per look with `data-look`).
 * Each group of parts is drawn twice: first an ink pass, its silhouette in thick ink, which leaves the
 * bold outline around the group without lines at the joints inside it; then a paint pass with the
 * base colours, the shadow shapes and the thin detail lines. Features may not import styles
 * (R-FE-03), so every route that shows him imports that file: `import "@/styles/walk-character.css"`
 * (today the Design Lab's Explore board).
 *
 * This is the controlled, server-safe form: it draws exactly the state, phase, turn and wave it is
 * given and never moves on its own. WalkCharacterAuto and WalkCharacterDriven
 * (walk-character-player.client.tsx) animate it.
 *
 * Size: the SVG fills the height of its box and keeps its shape (pass a height class). Lines scale
 * with him. Accessibility: decoration by default (aria-hidden); give `label` when the figure itself
 * carries meaning.
 */
import type { ReactNode, Ref } from "react";
import { cn } from "@/lib/cn";
import { FIGURE_BOX, MAN, type CharacterBuild, type CharacterLook } from "./look";
import * as paths from "./paths";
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

const { MIRROR, capsule, capsuleShade, line, moveDown, rotate, rounded } = paths;

/** Draws a group of parts twice: the ink pass (true) for its outline, then the paint pass (false). */
function Inked({ draw }: { draw: (ink: boolean) => ReactNode }) {
  return (
    <>
      {draw(true)}
      {draw(false)}
    </>
  );
}

/** A trouser leg: rounded at the top, where it goes under the part above, with a flat hem. */
function trouserLeg(centre: number, top: number, hem: number, topWidth: number, hemWidth: number) {
  const upper = topWidth / 2;
  const lower = hemWidth / 2;
  return [
    `M${rounded(centre - upper)} ${rounded(top)}`,
    `A${rounded(upper)} ${rounded(upper)} 0 0 1 ${rounded(centre + upper)} ${rounded(top)}`,
    `L${rounded(centre + lower)} ${rounded(hem)}`,
    `Q${rounded(centre)} ${rounded(hem + 1)} ${rounded(centre - lower)} ${rounded(hem)}Z`,
  ].join(" ");
}

/** The hem's edge, drawn at outline weight because the leg falls over the shoe there. */
function hemEdge(centre: number, hem: number, hemWidth: number) {
  const lower = hemWidth / 2;
  return `M${rounded(centre + lower)} ${rounded(hem)}Q${rounded(centre)} ${rounded(hem + 1)} ${rounded(centre - lower)} ${rounded(hem)}`;
}

const THIGH_WIDTH = 19;
const KNEE_WIDTH = 15;
const HEM_WIDTH = 13;
const SLEEVE_WIDTH = 13;
const SLEEVE_END_WIDTH = 11.5;
const FOREARM_WIDTH = 9.5;
const WRIST_WIDTH = 8;

/* ---------- Side view ---------- */

function SideLeg({ build, leg, far }: { build: CharacterBuild; leg: LegPose; far?: boolean }) {
  const { across: hipX, down: hipY } = build.hip;
  const knee = hipY + build.thigh;
  const ankle = knee + build.shin;
  const hem = ankle + 1;
  const sole = ankle + build.ankleToSole;
  const heel = hipX - build.heel;
  const toe = hipX + build.toe;
  const ankleTurn = -(leg.pitch - leg.hip + leg.knee);
  const shoe = paths.sideShoePath(hipX, heel, toe, ankle, sole);
  const shin = trouserLeg(hipX, knee - 2, hem, KNEE_WIDTH, HEM_WIDTH);
  const thigh = capsule(hipX, hipY, knee + 2, THIGH_WIDTH, KNEE_WIDTH);
  return (
    <g className={cn("wc-leg", far && "wc-far")} transform={rotate(-leg.hip, hipX, hipY)}>
      <Inked
        draw={(ink) => (
          <>
            <g transform={rotate(leg.knee, hipX, knee)}>
              <g transform={rotate(ankleTurn, hipX, ankle)}>
                {ink ? (
                  <path className="wc-ink" d={shoe} />
                ) : (
                  <>
                    <path className="wc-shoe" d={shoe} />
                    <path className="wc-shoe-shade" d={paths.sideShoeShade(heel, toe, sole)} />
                    <path className="wc-sole" d={paths.sideSolePath(heel, toe, sole)} />
                    <path className="wc-detail" d={line(heel, sole - 2, toe + 0.6, sole - 2)} />
                    <path className="wc-detail" d={paths.sideShoeStrap(hipX, ankle)} />
                  </>
                )}
              </g>
              {ink ? (
                <path className="wc-ink" d={shin} />
              ) : (
                <>
                  <path className="wc-trousers" d={shin} />
                  <path
                    className="wc-trousers-shade"
                    d={capsuleShade(hipX, knee - 2, hem, KNEE_WIDTH, HEM_WIDTH)}
                  />
                  <path className="wc-detail" d={line(hipX + 3, knee + 4, hipX + 2.6, hem - 4)} />
                  <path className="wc-edge" d={hemEdge(hipX, hem, HEM_WIDTH)} />
                </>
              )}
            </g>
            {ink ? (
              <path className="wc-ink" d={thigh} />
            ) : (
              <>
                <path className="wc-trousers" d={thigh} />
                <path
                  className="wc-trousers-shade"
                  d={capsuleShade(hipX, hipY, knee + 2, THIGH_WIDTH, KNEE_WIDTH)}
                />
                <path className="wc-detail" d={line(hipX + 4, hipY + 14, hipX + 3.2, knee - 2)} />
              </>
            )}
          </>
        )}
      />
    </g>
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
  const forearm = capsule(shoulderX, elbow - 2, wrist - 1, FOREARM_WIDTH, WRIST_WIDTH);
  const hand = paths.sideHandPath(shoulderX, wrist);
  const sleeve = capsule(shoulderX, shoulderY, elbow - 3, SLEEVE_WIDTH, SLEEVE_END_WIDTH);
  const cuff = paths.cuffPath(shoulderX, elbow);
  const watch = look.outfit.watch && !far;
  return (
    <g
      className={cn("wc-arm", far && "wc-far")}
      transform={rotate(-arm.shoulder, shoulderX, shoulderY)}
    >
      <Inked
        draw={(ink) => (
          <>
            <g transform={rotate(-arm.elbow, shoulderX, elbow)}>
              {ink ? (
                <>
                  <path className="wc-ink" d={forearm} />
                  <path className="wc-ink" d={hand} />
                </>
              ) : (
                <>
                  <path className="wc-skin" d={forearm} />
                  <path
                    className="wc-skin-shade"
                    d={capsuleShade(shoulderX, elbow - 2, wrist - 1, FOREARM_WIDTH, WRIST_WIDTH)}
                  />
                  {watch ? (
                    <>
                      <path
                        className="wc-watch wc-lined-thin"
                        d={paths.watchPath(shoulderX, wrist)}
                      />
                      <circle
                        className="wc-watch-face wc-lined-thin"
                        cx={shoulderX + 1}
                        cy={wrist - 4.5}
                        r={1.9}
                      />
                    </>
                  ) : null}
                  <path className="wc-skin wc-lined-thin" d={hand} />
                  <path className="wc-skin-shade" d={paths.sideHandShade(shoulderX, wrist)} />
                </>
              )}
            </g>
            {ink ? (
              <>
                <path className="wc-ink" d={sleeve} />
                <path className="wc-ink" d={cuff} />
              </>
            ) : (
              <>
                <path className="wc-shirt" d={sleeve} />
                <path
                  className="wc-shirt-shade"
                  d={capsuleShade(shoulderX, shoulderY, elbow - 3, SLEEVE_WIDTH, SLEEVE_END_WIDTH)}
                />
                <path className="wc-detail" d={paths.sleeveFold(shoulderX, shoulderY)} />
                <path className="wc-shirt wc-lined-thin" d={cuff} />
                <path className="wc-shirt-shade" d={paths.cuffShade(shoulderX, elbow, 1)} />
                <path
                  className="wc-detail"
                  d={line(shoulderX - 6.1, elbow - 4.8, shoulderX + 6.1, elbow - 4.8)}
                />
              </>
            )}
          </>
        )}
      />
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
      <Inked
        draw={(ink) =>
          ink ? (
            <>
              <path className="wc-ink" d={paths.SIDE_HAIR} />
              <path className="wc-ink" d={paths.SIDE_HEAD} />
            </>
          ) : (
            <>
              <path className="wc-skin wc-lined-thin" d={paths.SIDE_HEAD} />
              <path className="wc-skin-shade" d={paths.SIDE_HEAD_SHADE} />
              {beard ? (
                <>
                  <path className="wc-beard" d={paths.SIDE_BEARD} />
                  <path className="wc-moustache" d={paths.SIDE_MOUSTACHE} />
                </>
              ) : null}
              <path className="wc-mouth-line" d={paths.SIDE_MOUTH} />
              <path className="wc-hair wc-lined-thin" d={paths.SIDE_HAIR} />
              <path className="wc-hair-light" d={paths.SIDE_HAIR_LIGHT} />
              {paths.SIDE_HAIR_CLUMPS.map((clump) => (
                <path key={clump} className="wc-hair-line" d={clump} />
              ))}
              <ellipse className="wc-skin wc-lined-thin" cx={57.5} cy={36} rx={3.4} ry={4.8} />
              <path className="wc-detail" d={paths.SIDE_EAR_INNER} />
              <ellipse className="wc-eye" cx={73.8} cy={31.2} rx={1.4} ry={1.9} />
              <circle className="wc-glint" cx={74.2} cy={30.6} r={0.45} />
              <path className="wc-brow" d={paths.SIDE_BROW} />
              <path className="wc-detail" d={paths.SIDE_NOSTRIL} />
            </>
          )
        }
      />
    </g>
  );
}

function SideBody({ look }: { look: CharacterLook }) {
  return (
    <>
      <Inked
        draw={(ink) =>
          ink ? (
            <>
              <path className="wc-ink" d={paths.SIDE_NECK} />
              <path className="wc-ink" d={paths.SIDE_SHIRT} />
            </>
          ) : (
            <>
              <path className="wc-skin" d={paths.SIDE_NECK} />
              <path className="wc-skin-shade" d={paths.SIDE_NECK_SHADE} />
              <path className="wc-shirt" d={paths.SIDE_SHIRT} />
              <path className="wc-shirt-shade" d={paths.SIDE_SHIRT_SHADE} />
              <path className="wc-detail" d={paths.SIDE_PLACKET} />
              <circle className="wc-button wc-lined-thin" cx={73.9} cy={77} r={0.85} />
              <circle className="wc-button wc-lined-thin" cx={73.7} cy={88} r={0.85} />
              <circle className="wc-button wc-lined-thin" cx={73.1} cy={99} r={0.85} />
              <path className="wc-detail" d={paths.SIDE_SHIRT_FOLD} />
              <path className="wc-shirt wc-lined-thin" d={paths.SIDE_COLLAR} />
            </>
          )
        }
      />
      <SideHead look={look} />
    </>
  );
}

/** The seat of the trousers and the belt, drawn over the tops of both thighs. Only its back and front
 * edges are outlined, so no line crosses the legs. */
function SideHips() {
  return (
    <>
      <path className="wc-trousers" d={paths.SIDE_SEAT} />
      <path className="wc-trousers-shade" d={paths.SIDE_SEAT_SHADE} />
      <path className="wc-edge" d={paths.SIDE_SEAT_LINE} />
      <path className="wc-edge" d={paths.SIDE_SEAT_FRONT} />
      <path className="wc-belt wc-lined-thin" d={paths.SIDE_BELT} />
      {paths.SIDE_BELT_LOOPS.map((loop) => (
        <path key={loop} className="wc-detail" d={loop} />
      ))}
      <path className="wc-buckle wc-lined-thin" d={paths.SIDE_BUCKLE} />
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

/**
 * One arm seen from the front on the visitor's left; the other is drawn mirrored. `shadeSide` keeps
 * the shadow on the right of the picture for both: 1 for this arm, -1 for the mirrored one.
 */
function FrontArm({
  build,
  look,
  arm,
  watch,
  shadeSide,
}: {
  build: CharacterBuild;
  look: CharacterLook;
  arm: ArmPose;
  watch: boolean;
  shadeSide: 1 | -1;
}) {
  const { across: shoulderX, down: shoulderY } = build.frontShoulder;
  const elbow = shoulderY + build.upperArm;
  const wrist = elbow + build.forearm;
  const forearm = capsule(shoulderX, elbow - 2, wrist - 1, FOREARM_WIDTH, WRIST_WIDTH);
  const hand = paths.frontHandPath(shoulderX, wrist);
  const sleeve = capsule(shoulderX, shoulderY, elbow - 3, SLEEVE_WIDTH, SLEEVE_END_WIDTH);
  const cuff = paths.cuffPath(shoulderX, elbow);
  return (
    <g className="wc-arm" transform={rotate(arm.shoulder, shoulderX, shoulderY)}>
      <Inked
        draw={(ink) => (
          <>
            <g transform={rotate(arm.elbow, shoulderX, elbow)}>
              {ink ? (
                <>
                  <path className="wc-ink" d={forearm} />
                  <path className="wc-ink" d={hand} />
                </>
              ) : (
                <>
                  <path className="wc-skin" d={forearm} />
                  <path
                    className="wc-skin-shade"
                    d={capsuleShade(
                      shoulderX,
                      elbow - 2,
                      wrist - 1,
                      FOREARM_WIDTH,
                      WRIST_WIDTH,
                      shadeSide,
                    )}
                  />
                  {watch && look.outfit.watch ? (
                    <path
                      className="wc-watch wc-lined-thin"
                      d={paths.watchPath(shoulderX, wrist)}
                    />
                  ) : null}
                  <path className="wc-skin wc-lined-thin" d={hand} />
                  <path
                    className="wc-skin-shade"
                    d={paths.frontHandShade(shoulderX, wrist, shadeSide)}
                  />
                </>
              )}
            </g>
            {ink ? (
              <>
                <path className="wc-ink" d={sleeve} />
                <path className="wc-ink" d={cuff} />
              </>
            ) : (
              <>
                <path className="wc-shirt" d={sleeve} />
                <path
                  className="wc-shirt-shade"
                  d={capsuleShade(
                    shoulderX,
                    shoulderY,
                    elbow - 3,
                    SLEEVE_WIDTH,
                    SLEEVE_END_WIDTH,
                    shadeSide,
                  )}
                />
                <path className="wc-shirt wc-lined-thin" d={cuff} />
                <path className="wc-shirt-shade" d={paths.cuffShade(shoulderX, elbow, shadeSide)} />
                <path
                  className="wc-detail"
                  d={line(shoulderX - 6.1, elbow - 4.8, shoulderX + 6.1, elbow - 4.8)}
                />
              </>
            )}
          </>
        )}
      />
    </g>
  );
}

function FrontHead({ look }: { look: CharacterLook }) {
  const beard = look.outfit.facialHair === "short-beard";
  const ears = [paths.FRONT_EAR_LEFT, paths.FRONT_EAR_RIGHT];
  return (
    <g className="wc-head" transform={FRONT_HEAD_SCALE}>
      <Inked
        draw={(ink) =>
          ink ? (
            <>
              {ears.map((ear) => (
                <ellipse
                  key={ear.centreX}
                  className="wc-ink"
                  cx={ear.centreX}
                  cy={ear.centreY}
                  rx={2.8}
                  ry={4.6}
                />
              ))}
              <path className="wc-ink" d={paths.FRONT_FACE} />
              <path className="wc-ink" d={paths.FRONT_HAIR} />
            </>
          ) : (
            <>
              {ears.map((ear) => (
                <ellipse
                  key={ear.centreX}
                  className="wc-skin"
                  cx={ear.centreX}
                  cy={ear.centreY}
                  rx={2.8}
                  ry={4.6}
                />
              ))}
              <path className="wc-skin-shade" d={paths.FRONT_EAR_RIGHT_SHADE} />
              {paths.FRONT_EAR_INNERS.map((inner) => (
                <path key={inner} className="wc-detail" d={inner} />
              ))}
              <path className="wc-skin wc-lined-thin" d={paths.FRONT_FACE} />
              <path className="wc-skin-shade" d={paths.FRONT_FACE_SHADE} />
              {beard ? (
                <>
                  <path className="wc-beard" d={paths.FRONT_BEARD} />
                  <path className="wc-moustache" d={paths.FRONT_MOUSTACHE} />
                </>
              ) : null}
              <path className="wc-mouth" d={paths.FRONT_MOUTH} />
              <path className="wc-hair wc-lined-thin" d={paths.FRONT_HAIR} />
              <path className="wc-hair-light" d={paths.FRONT_HAIR_LIGHT} />
              {paths.FRONT_HAIR_CLUMPS.map((clump) => (
                <path key={clump} className="wc-hair-line" d={clump} />
              ))}
              {paths.FRONT_BROWS.map((brow) => (
                <path key={brow} className="wc-brow" d={brow} />
              ))}
              <ellipse className="wc-eye" cx={53.8} cy={32.5} rx={1.4} ry={1.9} />
              <ellipse className="wc-eye" cx={66.2} cy={32.5} rx={1.4} ry={1.9} />
              <circle className="wc-glint" cx={54.2} cy={31.9} r={0.45} />
              <circle className="wc-glint" cx={66.6} cy={31.9} r={0.45} />
              <path className="wc-detail" d={paths.FRONT_NOSE} />
            </>
          )
        }
      />
    </g>
  );
}

/** One leg seen from the front, on the visitor's left at `centre`; the shoe is mirrored for the other. */
function FrontLeg({ centre, mirrored }: { centre: number; mirrored: boolean }) {
  const top = 114;
  const hem = 209;
  const leg = trouserLeg(centre, top, hem, KNEE_WIDTH, HEM_WIDTH);
  const shoeTurn = mirrored ? MIRROR : undefined;
  return (
    <Inked
      draw={(ink) => (
        <>
          <g transform={shoeTurn}>
            {ink ? (
              <path className="wc-ink" d={paths.FRONT_SHOE} />
            ) : (
              <>
                <path className="wc-shoe" d={paths.FRONT_SHOE} />
                <path className="wc-shoe-shade" d={paths.FRONT_SHOE_SHADE} />
                <path className="wc-detail" d={paths.FRONT_SHOE_WELT} />
              </>
            )}
          </g>
          {ink ? (
            <path className="wc-ink" d={leg} />
          ) : (
            <>
              <path className="wc-trousers" d={leg} />
              <path
                className="wc-trousers-shade"
                d={capsuleShade(centre, top, hem, KNEE_WIDTH, HEM_WIDTH)}
              />
              <path className="wc-detail" d={line(centre, top + 14, centre - 0.3, hem - 5)} />
              <path className="wc-edge" d={hemEdge(centre, hem, HEM_WIDTH)} />
            </>
          )}
        </>
      )}
    />
  );
}

function FrontFigure({ look, pose, lift }: { look: CharacterLook; pose: FrontPose; lift: number }) {
  const { build } = look;
  return (
    <g transform={moveDown(lift)}>
      <FrontLeg centre={52.5} mirrored={false} />
      <FrontLeg centre={67.5} mirrored />
      <path className="wc-trousers" d={paths.FRONT_SEAT} />
      <path className="wc-trousers-shade" d={paths.FRONT_SEAT_SHADE} />
      {paths.FRONT_SEAT_SIDES.map((side) => (
        <path key={side} className="wc-edge" d={side} />
      ))}
      <path className="wc-detail" d={paths.FRONT_FLY} />
      <Inked
        draw={(ink) =>
          ink ? (
            <>
              <path className="wc-ink" d={paths.FRONT_NECK} />
              <path className="wc-ink" d={paths.FRONT_SHIRT} />
            </>
          ) : (
            <>
              <path className="wc-skin" d={paths.FRONT_NECK} />
              <path className="wc-shirt" d={paths.FRONT_SHIRT} />
              <path className="wc-shirt-shade" d={paths.FRONT_SHIRT_SHADE} />
              <path className="wc-skin wc-lined-thin" d={paths.FRONT_V} />
              <path className="wc-skin-shade" d={paths.FRONT_NECK_SHADE} />
              {paths.FRONT_COLLARS.map((collar) => (
                <path key={collar} className="wc-shirt wc-lined-thin" d={collar} />
              ))}
              <path className="wc-detail" d={paths.FRONT_PLACKET} />
              <path className="wc-detail" d={paths.FRONT_POCKET} />
              {paths.FRONT_SHIRT_FOLDS.map((fold) => (
                <path key={fold} className="wc-detail" d={fold} />
              ))}
              <circle className="wc-button wc-lined-thin" cx={60} cy={74} r={0.9} />
              <circle className="wc-button wc-lined-thin" cx={60} cy={85} r={0.9} />
              <circle className="wc-button wc-lined-thin" cx={60} cy={96} r={0.9} />
            </>
          )
        }
      />
      <path className="wc-belt wc-lined-thin" d={paths.FRONT_BELT} />
      {paths.FRONT_BELT_LOOPS.map((loop) => (
        <path key={loop} className="wc-detail" d={loop} />
      ))}
      <path className="wc-buckle wc-lined-thin" d={paths.FRONT_BUCKLE} />
      <g transform={MIRROR}>
        <FrontArm build={build} look={look} arm={pose.farArm} watch shadeSide={-1} />
      </g>
      <FrontArm build={build} look={look} arm={pose.nearArm} watch={false} shadeSide={1} />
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

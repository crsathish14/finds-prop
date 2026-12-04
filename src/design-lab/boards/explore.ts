import type { LabEntry } from "../types";
import {
  WalkCharacterDrivenDemo,
  WalkCharacterFramesDemo,
  WalkCharacterLeftDemo,
  WalkCharacterSceneDemo,
  WalkCharacterStandingDemo,
  WalkCharacterTurnDemo,
  WalkCharacterWalkDemo,
} from "./explore-demos";

/**
 * What the cartoon walkthrough is drawn with (BUILDER_WALKTHROUGH_PLAN.md, owner 4 Dec 2026). So far
 * the walking man (section 12, option A), built before the rest so his look can be approved on the
 * CI pictures. It has its own board so the experimental parts stay apart from the live ones. The
 * nearest approved screen is the project page, where the walkthrough will start.
 */
export const EXPLORE: LabEntry[] = [
  {
    id: "walk-character-walking",
    name: "Walking man: walk",
    description:
      "The walkthrough's man (an Indian man in his thirties, smart-casual shirt and trousers) drawn as an SVG cut-out: head, hair, body, upper and lower arms and legs and feet are separate parts turned about their joints. Walking in side view facing right: legs and arms swing and the body bobs, worked out so the feet stay on the floor. Shown looping at two sizes. Decoration: hidden from screen readers. Under reduced motion he stands still.",
    sources: [],
    Demo: WalkCharacterWalkDemo,
  },
  {
    id: "walk-character-frames",
    name: "Walking man: walk cycle frames",
    description:
      "One walk cycle (two steps) as eight still frames, an eighth of a cycle apart: the near foot lands at phase 0, the far foot at phase 0.5. The same frames the controlled mode draws for a given phase; this row is what a picture can show of the walk.",
    sources: [],
    Demo: WalkCharacterFramesDemo,
  },
  {
    id: "walk-character-standing",
    name: "Walking man: standing",
    description:
      "Standing still in side view, weight on both feet and arms relaxed: where he waits when scrolling stops. Facing right and facing left (the same drawing mirrored).",
    sources: [],
    Demo: WalkCharacterStandingDemo,
  },
  {
    id: "walk-character-turn",
    name: "Walking man: turn to the visitor",
    description:
      "At the end of the walk he turns to face the visitor and waves twice, then stays facing them (beside Plan a visit). The body narrows, swaps to the front drawing and widens again with a small hop, which reads as a turn in this flat style. Shown looping (side view, turn, wave, turn back) and as still frames. Under reduced motion he is shown already facing the visitor.",
    sources: [],
    Demo: WalkCharacterTurnDemo,
  },
  {
    id: "walk-character-left",
    name: "Walking man: facing left",
    description:
      "Walking to the left: the side view mirrored, for scenes where the path runs right to left and for walking back when the visitor scrolls up.",
    sources: [],
    Demo: WalkCharacterLeftDemo,
  },
  {
    id: "walk-character-driven",
    name: "Walking man: controlled by steps",
    description:
      "The mode the walkthrough will tie to scrolling: he walks exactly as far as the steps value says, moved one step length per step so his feet do not slide, and settles into standing a moment after the value stops changing. Going back turns him round. Here a slider stands in for the scroll.",
    sources: [],
    Demo: WalkCharacterDrivenDemo,
  },
  {
    id: "walk-character-scene",
    name: "Walking man: size in a scene",
    description:
      "His size in a 16:9 scene drawn from 1.5 m with the horizon 45% down (plan section 4). The horizon crosses him at the chin wherever he stands, so he is sized from where his feet are: about half the scene's height near the bottom, smaller further back. The plain floor and sky stand in for a cartoon scene.",
    sources: [],
    Demo: WalkCharacterSceneDemo,
  },
];

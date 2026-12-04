/**
 * Builder explore: the cartoon city map and the cartoon walkthrough of a project
 * (BUILDER_WALKTHROUGH_PLAN.md, owner 4 Dec 2026). Experimental; nothing here is on a public page yet.
 *
 * So far only the walking character (plan section 12, option A): an SVG cut-out man who walks,
 * stands and turns to the visitor. WalkCharacter draws one pose (controlled, server-safe);
 * WalkCharacterAuto plays a state on its own; WalkCharacterDriven walks as far as `steps` says, for
 * tying him to scrolling. The pose maths is in character/pose.ts, the colours in
 * src/styles/walk-character.css, which every route that shows him must import (features may not
 * import styles). Shown on the Design Lab "Explore" board.
 */
export { FIGURE_BOX, MAN } from "./character/look";
export { sceneHeight, stepLength } from "./character/pose";
export { WalkCharacter } from "./character/walk-character";
export { WalkCharacterAuto, WalkCharacterDriven } from "./character/walk-character-player.client";

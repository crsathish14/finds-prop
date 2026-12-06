import type { LabEntry } from "../types";
import { ExplorePageDemo } from "./explore-demos";

/**
 * The Explore board: the /explore page's world (ADR-235), one live 3D view per step. It has its own board, apart from
 * Discovery (which keeps the engine's views), so each board's picture in CI stays within the 30 s a board test has:
 * fifteen 3D views on one board no longer fit on a slow runner.
 */
export const EXPLORE: LabEntry[] = [
  {
    id: "explore-page",
    name: "Explore in 3D: the page",
    description:
      "The /explore page's world (ADR-235) with fictional projects, each view starting at one step: the city with one tag per builder and the area names on the ground; a builder picked, the other builders sunk to stubs; the builder's world with one tag per project; one project in focus with its area, status and Enquire; its floors opened, the floors with free flats glowing; and a guest's city with no names at all (on the page the first tap opens the phone sign-in). Tapping moves each view on as on the page: a building picks, flies in or opens floors, empty ground goes back one step. The tags are real links. On the page every step is its own address, so the browser's back button goes back one step. The pictures in CI come from software drawing, so they are looked at, not compared.",
    sources: [],
    Demo: ExplorePageDemo,
  },
];

# ADR-237 · Building descriptions for the 3D view

- Status: Accepted. Owner in chat, 6 Dec 2026: approved the plan "Real buildings from elevation pictures" (`ELEVATION_3D_PLAN.md`, outside the repo) with every recommended answer (D1 to D8).
- Date: 2026-12-06
- Related: ADR-233 (the 3D data), ADR-234 (three.js and the engine), ADR-235 (the /explore page and its detail kits), R-GEN-11 (names)
- Class: C1 (code only: no database, no page, no new words; the data and the admin box come in later PRs)

## Context

Every tower in "Explore in 3D" is guessed from the project's numbers (towers, floors, kind, the builder's colours). The owner wants a project's own building to look like its elevation picture. A builder's 3D file is not available, and AI picture-to-3D is not used. So the app draws each building from shared parts, following a short description that a Claude chat writes from the picture and the admin pastes in.

## Decision

1. **A description is plain data, checked by one set of rules.** `src/features/explore/elevation/schema.ts` (zod, strict: unknown fields and parts are refused) is used by the 3D view now, and by the admin box (PR 3) and the check command (PR 4) later. A description is at most 16 KB and carries `version: 1`. It holds:
   - `outline`: a shape from a short list (`rectangle`, `L`, `U`, `T`, `courtyard`, `cut-corners`) with its sizes in metres, or free `points` (with an optional `bend` per side for a curved side). Corners are `[across, back]` from the front-left corner, going round anticlockwise seen from above. The sides are numbered from 1, starting with the front.
   - `sides`: for a numbered side, its `bays` from left to right as seen from outside (each a part with a width), and `floors` rows that replace the bays on some floors (`"1"`, `"2"`, … or `"top"`). A side not described is a plain wall with evenly spaced windows.
   - `wings` that stop some floors lower, `ground` (stilts, parking, lobby), `top` (parapet or overhang, terrace planters, head room), `compound` (wall, gate) and `colours` (body, trim, accent, wood).
   - Colours are names from a fixed palette of 16 (white, off-white, cream, …, teak, walnut, oak). The colours themselves are tokens in `src/styles/explore.css` (`--explore-elevation-*`), like every 3D colour (ADR-234).
2. **Problems are plain sentences.** `checkElevation(text, { floors })` reads the text or object and returns the description or a list of problems in plain English that name the place ("Side 1, bay 2: unknown part “balconi-frame”. Known parts: …", "Side 1: the bays add up to 16 m but the side is 14 m long.", "Side 1, bay 2: floor 5 is above the building's top floor (G + 3)."). With the project's floors it also checks floor numbers and wings. The sentences are not yet visitor words: PR 3 lists them for the owner's approval before the admin box shows them.
3. **First parts, from the sample picture:** `wall`, `band`, `boards` (wood-look, across or up, with a framed window and wall lights), `window` (frame, sunshade, size), `window-row`, `balcony` (sticking out or recessed, glass, bar or solid railing), `balcony-frame` (a frame round a balcony over consecutive floors, with a screen), `box` (a wood or solid box sticking out, with a window), `screen` (patterns `tree`, `leaves`, `lines`, `dots`). A new part is added in code when a real building needs one, and every later project can use it.
4. **Pieces are planned by a pure function.** `plan/elevation.ts` turns a description and the project's floors (G + N) into building pieces in the tower's own frame: the outline's blocks (wings cut into convex pieces, each to its own height), boxes in named colours, glass panes (each marked lit or not, from a seed per tower), railings, pictured panels, wall lights, plants, cars, the roof bands and the compound's wall and gate. It holds no three.js and is unit tested (floors, bays, windows placement, wings, the plain side).
5. **One description per project, used only when present.** `ExploreProject.elevation` is optional. A project with one draws every tower from it (the tower's size becomes the outline's); a project without one keeps the guessed tower, unchanged. Villas and plots never use one.
6. **New kits in `scene/kits/elevation/`.** `body` (every level: the outline raised to its height in its own colours, the roof band, the stilts' columns), `parts` (strong and normal levels, like the guessed towers' balconies: boxes, glass, railings, panels, lights, shrubs), `compound` (strong and normal: pillars along the site's front wall and the gate), and `building`, which joins them with the existing cars, shade, and builder's name sign. All parts are instanced per builder. The panels' pictures (wood boards, screen patterns, bar railings, gate slats) are drawn by the app's own code as numbers, never cut from a builder's picture.
7. **Everything else keeps working.** The quality levels (the city at a distance gets only the raised outline and its roof band), the real-looking finish (the kitbag's materials), the evening (windows the plan marks lit glow; wall lights glow), the site-layer order and flicker rules (the body and bands are meshes over the ground like the guessed towers), the name sign, the floors (every part of the building counts as the tower and hides while its floors are open; the compound stays) and the flight.
8. **The Design Lab** shows the sample building in the Discovery board's 3D engine specimen, in place of the plotted-layout view (still six views, so the board's picture stays within its time limit).

## Consequences

- No database change yet: PR 2 adds `projects.elevation` (admin-only writes, readers carry it), PR 3 the admin box, PR 4 the guide for Claude and the check command.
- The sample building (`SAMPLE_ELEVATION_PROJECT`) is fictional and kept out of the fictional city (`SAMPLE_PROJECTS`), so the city views are unchanged.
- CI draws the Lab in software, so its pictures are looked at, not compared.

# ADR-234 · `three` for the 3D explore view

- Status: Accepted. Owner in chat, 4 Dec 2026: approved the plan "Explore in 3D" (kept outside the repo as `EXPLORE_3D_PLAN.md`) with every recommended answer, including D6 ("add `three`, downloaded only on `/explore`").
- Date: 2026-12-04
- Related: ADR-233 (the data), R-DEP-01 (`docs/engineering/dependencies.md`), ADR-120 (charts without a library)
- Class: C2 (new dependency). This change only adds the package; the engine that uses it comes in the next pull request.

## Context

The owner asked for a continuous 3D world at `/explore` (city, builder, project, floors) and a small turning view of one project at the top of the project page. The buildings are drawn by the app from each project's own data. Drawing in 3D in a browser means WebGL; writing our own WebGL layer (shaders, buffers, shadows, picking, tone mapping, instancing) would be thousands of lines that a well-known library already has.

## Decision

1. **Add `three@0.187.0`** (runtime) and **`@types/three@0.187.0`** (types, development only), exact versions, both MIT. `three` has no dependencies and no install script. `@types/three` brings only type packages and small helpers used by its type files (`@types/webxr`, `@types/stats.js`, `@tweenjs/tween.js`, `fflate`, `meshoptimizer`, `@dimforge/rapier3d-compat`); none of them reach the browser.
2. **Only on the 3D views.** The engine is loaded with a dynamic `import()` from a client island after the device is checked for WebGL, so its chunk (about 150 KB compressed for the parts we use) is downloaded only on `/explore` and by the small view on the project page when it scrolls into sight. No other page gets heavier. Pages without WebGL never download it.
3. **Only the core.** Import from `three` itself; nothing from `three/examples` or `three/addons` without a new note here, so the bundle stays small and the code stays ours (camera, drag, pinch, flights and tags are our own small modules).
4. **No game engine, no React wrapper** (for example `@react-three/fiber`): the scene lives outside React's render cycle, in one engine class that a client component starts and disposes.

## Part 2: the engine (`src/features/explore`, step 3b of the plan)

5. **Layers, so later detail never means a rewrite** (owner, 4 Dec): data (`types.ts`) → building plan (`plan/`, pure and tested: where a project stands, its shape, guesses for missing towers and floors, the city's ground) → drawing kits (`scene/kits/`, one kit per part: tower, office, villa, plot, co-working block, open land, wall and gate, pool, tree, car, crane, site board, balcony, roof) → light and atmosphere (`scene/light.ts`) → camera and touch (`camera/`, pure: orbit limits, drag, pinch, wheel, flights; tap versus drag) → quality levels (`quality.ts`).
6. **Three foundations from day one.** (a) Quality levels strong, normal and weak: each kit names the levels it draws on, and the renderer reads the level's sharpness, shadows and tree density; the level is guessed from the device (cores, memory, touch, screen, data saver) and can be forced. (b) The lighting pipeline: sRGB output, ACES tone mapping, a sky and ground light plus a sun, soft shadows only on strong devices, fog fitted to the view; evening light can be added later without touching the kits. (c) Repeated pieces (trees, cars, balconies, window bays, plot pegs) are instanced per builder, so a whole city stays a few hundred draw calls; tower bodies carry a canvas-drawn facade repeated by UV.
7. **Where a project stands.** Latitude and longitude become metres from the middle of the city's projects, squeezed on a log curve so a whole city fits a phone (about 1 to 14 near the middle, 20 km out lands about 400 m away), then overlapping sites are nudged apart. Deterministic: the same projects always land in the same places, whatever order the rows come in.
8. **Stylised ground per city, typed by hand** (D7): Chennai's coast, the Adyar, OMR, ECR, GST, the Inner Ring Road and Velachery Main Road; Madurai's Vaigai and five main roads. No map data is downloaded or stored (no OpenStreetMap).
9. **Colours are tokens** (`--explore-*` in `src/styles/explore.css`, imported by `globals.css`); the engine reads them from the page, with a grey fallback, so no colour literal lives in the feature code.
10. **The canvas** (`ExploreCanvas`, a client island) checks for WebGL, then loads the engine with a dynamic `import()`; without WebGL it shows the fallback it is given. The scene lives outside React's render cycle and is disposed when the island unmounts.
11. **Design Lab.** "Explore in 3D: the engine" on the Discovery board shows fictional projects (`sample.ts`) from six fixed cameras. CI draws them in software, so the pictures are attached for the owner to look at, not compared pixel by pixel; the pure modules carry the real tests.

## Alternatives weighed

- **Our own WebGL code:** no download beyond our code, but far more code to write and keep correct (shadows, colour handling, picking), and no community fixes.
- **`babylon.js` or `playcanvas`:** full engines, several times larger, with features we do not need (physics, audio, editors).
- **`@react-three/fiber` and `drei`:** pleasant to write but adds two more packages and ties every frame to React; our scene does not need it.
- **Pre-rendered pictures or video:** cannot follow live data (new projects, sold floors) or be turned by the visitor.

## Need, size, maintenance and licence (R-DEP-01)

- Need: drawing the 3D city, builder and project views from live data.
- Size: about 21 MB unpacked on disk; about 150 KB compressed in the browser for the parts used, only on the 3D views.
- Maintenance: released about monthly by a large group of maintainers, widely used, no known open advisories for this version (`npm audit` runs in CI).
- Licence: MIT (and MIT for the type package). Allowed by the licence policy.

## Consequences

- The dependency check (G-11) reports the two packages; `npm audit` covers them in CI.
- Upgrades go through Dependabot to `develop`, like every package.
- Rollback: remove the two packages; nothing uses them until the engine pull request.

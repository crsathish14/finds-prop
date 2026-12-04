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

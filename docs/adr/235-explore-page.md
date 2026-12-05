# ADR-235 · The /explore page: one 3D world with its steps in the address

- Status: Accepted. Owner in chat, 4 Dec 2026: approved the plan "Explore in 3D" (`EXPLORE_3D_PLAN.md`, outside the repo) with every recommended answer (D1 to D8), and "everything falls back with an environment flag".
- Date: 2026-12-05
- Related: ADR-233 (the data and readers), ADR-234 (three.js and the engine), ADR-171 (login wall on lists), ADR-017 (public projections), R-FE-11 (state in the URL), R-FE-17 (flags)
- Class: C2 (a new page and a new open Server Action, behind a flag)

## Context

Steps 1 to 3 of the plan gave the two project fields, the readers (`explore_city` for signed-in visitors, `explore_builder` and `explore_floors` for everybody) and the engine. Step 4 is the page: the city, a builder picked, the builder's world, one project and its floors, as one continuous scene with no buttons over the picture.

## Decision

1. **Behind `FLAG_EXPLORE_3D`** (server environment, off by default, read like `FLAG_BUYER_INTEREST`). Off: `/explore` is "not found", nothing links to it, every page is as before. The page is `noindex`; the builder and project pages stay the ones that rank (D3).
2. **Every step is an address:** `/explore?city=&pick=&b=&p=&floors=1`. `pick` is the builder picked in the city (the others sink), `b` the builder's world, `p` the project (by slug), `floors=1` its floors. The island pushes each step with `history.pushState` (no page load, so the camera flies), the browser's back and forward move the world, and tapping empty ground goes back through the same history when the previous entry is the step above. Values in the wrong shape, and builders or projects that are not on hand, are dropped (R-FE-11). The parsing, the checks, "one step back" and "what a tap leads to" are one pure, tested module (`state.ts`).
3. **Taps** (plan section 1): in the city a building or a builder's tag picks the builder; a building of the picked builder flies into their world; a project flies in and the camera circles it slowly; a project's tower opens its floors (floors with free flats glow, a tapped floor shows its counts, BHK, sizes and facings in its tag, no prices, D5); a building of another builder picks that builder in the city; empty ground goes back one step. Drag turns, pinch and wheel zoom, a tap is a press that moves under 5 px (the engine's gestures). Reduced motion: cuts instead of flights.
4. **Tags are real links** over their buildings, moved after each drawn frame and hidden behind the camera; Enter on a tag is a tap. The same builders and projects are also a list hidden from sight (shown when keyboard focus enters it). Area names lie on the ground (the eight biggest areas; thinning by zoom is step 6). A first-visit hint line fades by itself.
5. **Login wall (D1 with ADR-171).** A signed-in visitor gets the whole city through `explore_city` with their own session and no shared cache. A guest gets a builder's world when the address names one (open, like the builder page) and otherwise **a made-up city**: the city's own hand-drawn ground with fictional buildings, no names and no tags, read from nothing (like the wall's blurred cards), because the real list may not reach a guest and reading it with the service role would widen the allow-list. The guest's first tap opens the inline phone sign-in of ADR-171 in a bottom sheet; after the code the page refreshes in place and the real city appears. Going up from a guest's builder world to the city loads the made-up city as a page.
6. **Floors** are read when a project comes into focus, through `loadExploreFloors`, a Server Action open to everybody: `explore_floors` is granted to `anon` already, carries no price or personal data, and the action reads through the cached public read. An address that opens the floors directly has them read by the page.
7. **Weak devices.** No WebGL, or a device reporting at most 2 cores and at most 2 GB, gets the plain list of builders and projects at the same address (for a guest's city: the login wall). The quality level (strong, normal, weak) is the engine's.
8. **The engine** gained what the page needs and nothing else: opened floors (the project's tower parts hidden, its tallest tower drawn as separate slabs that move apart; balconies, roof parts and office fins now count as the tower for taps and hiding), a slow turn that can be switched, and the screen points of tags. Units carry no tower, so the floors open on the project's tallest tower.

## Consequences

- New visitor words (`explore3d.*` in `en.json`) await the owner's approval (D8).
- The Design Lab's Discovery board has "Explore in 3D: the page" with six views (city, picked, builder, project, floors, guest's city) that can be tapped; CI draws them in software, so the pictures are looked at, not compared.
- No end-to-end test opens `/explore`: the flag is off in CI, and the scene is drawn in software there. The pure modules and the page's flag behaviour are unit tested.
- Next: step 6 (two cities, tags by zoom), step 7 (detail kits).

## Step 5: the project strip and sheet, links in, the turntable, analytics (5 Dec 2026)

9. **Steps move through the router.** Each step is now `router.push` (no scroll) with an optimistic step, so the camera still flies at once while the server sends the step's extras; the browser's back and the ground tap work as before. The world keeps its scene across these re-renders (it rebuilds only when the set of projects changes).
10. **The project strip and sheet** (owner approved 4 Dec 2026 as the one exception to "no buttons over the picture"): a slim strip at the bottom of the scene for the project in focus with name, area, "From … · BHK · possession" and Enquire. A tap or a pull up opens a sheet with the project page's own sections (`ProjectScreen` without its breadcrumb, heading one level lower), so the content lives once; Enquire, on the strip or the project's tag, opens the sheet at the enquiry card, which keeps today's rules, and its sign-in comes back to the same scene.
11. **Links in, only while the flag is on:** "See in 3D" on the builder page (the builder's world), on the project page (the project) and next to the home page's new launches (the city).
12. **The project page's turntable:** a small live view of just that project above the photos, turning slowly; a sideways drag turns it, the page still scrolls, the wheel stays with the page. "See in 3D" opens `/explore` at the project; "N photos" goes to the gallery. It starts only once on screen and the page is idle; no WebGL, a weak device or reduced motion get the first photo instead. A project without a map point keeps the page as before.
13. **Analytics (GA4, after consent only):** `explore_open`, `explore_builder_pick`, `explore_builder_open`, `explore_project_open`, `explore_floors_open`, `explore_enquiry_start`, sent through a small `trackAnalyticsEvent` that does nothing without consent or without the tag.

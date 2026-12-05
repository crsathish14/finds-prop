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
- Next: step 7 (detail kits).

## Step 5: the project strip and sheet, links in, the turntable, analytics (5 Dec 2026)

9. **Steps move through the router.** Each step is now `router.push` (no scroll) with an optimistic step, so the camera still flies at once while the server sends the step's extras; the browser's back and the ground tap work as before. The world keeps its scene across these re-renders (it rebuilds only when the set of projects changes).
10. **The project strip and sheet** (owner approved 4 Dec 2026 as the one exception to "no buttons over the picture"): a slim strip at the bottom of the scene for the project in focus with name, area, "From … · BHK · possession" and Enquire. A tap or a pull up opens a sheet with the project page's own sections (`ProjectScreen` without its breadcrumb, heading one level lower), so the content lives once; Enquire, on the strip or the project's tag, opens the sheet at the enquiry card, which keeps today's rules, and its sign-in comes back to the same scene.
11. **Links in, only while the flag is on:** "See in 3D" on the builder page (the builder's world), on the project page (the project) and next to the home page's new launches (the city).
12. **The project page's turntable:** a small live view of just that project above the photos, turning slowly; a sideways drag turns it, the page still scrolls, the wheel stays with the page. "See in 3D" opens `/explore` at the project; "N photos" goes to the gallery. It starts only once on screen and the page is idle; no WebGL, a weak device or reduced motion get the first photo instead. A project without a map point keeps the page as before.
13. **Analytics (GA4, after consent only):** `explore_open`, `explore_builder_pick`, `explore_builder_open`, `explore_project_open`, `explore_floors_open`, `explore_enquiry_start`, sent through a small `trackAnalyticsEvent` that does nothing without consent or without the tag.

## Step 6: two cities, many builders, phone speed (5 Dec 2026)

14. **Two cities through the clouds.** Each city sets how far out the camera may go: twice its whole view (never less than before). Past 1.3 times the whole view the clouds fade in (a soft layer over the scene, its colours in `explore.css`); deep in them the other city is offered ("Go down into Madurai", a real link to `?city=madurai`). Following it loads that city, which starts above the clouds and comes down to its whole view (a cut with reduced motion). A guest goes down into the other made-up city.
15. **Tags by distance.** Area names carry their builder count ("OMR · 12 builders"). In a city of more than six builders, far out (beyond three quarters of the whole view's distance, and always in the clouds), only area names, the picked builder and sponsored or featured builders keep their tags; closer, every builder's tag shows. Sponsored and featured builders' tags are placed right after the one in focus, so they win a crowded spot (something that can be sold, plan section 1).
16. **Speed on phones.** Tags are measured once per set and moved only when their place changes, so a moving frame writes little to the page. A slow turn (the project page's turntable, a project in focus) stops while its canvas is off screen and starts again when seen; browsers already stop drawing in hidden tabs, and a still scene draws nothing. The Design Lab's page views stand still (no slow turn), so the board's picture can be taken.

## Map fix: the shore, the sea and the area names (5 Dec 2026)

17. **The shore makes room for the sites.** The squeeze brings a few kilometres of real shore down to a few scene metres, and nudging pushes edge sites further out, so seaside sites stood in the sea though their map points are on land. The sites stay where they are; after they are placed and nudged, the coast is bent seaward (each point moves east only, fading back to the drawn line) until it clears every site by the land half of the sand plus a little beach, and the sea, the sand and the Adyar's mouth follow it. A city with no sea (Madurai) is unchanged.
18. **No streaks on the water.** The land is drawn with the sea cut out (they meet at the coast and never overlap), and the sand, rivers, kerbs and roads lie flat at ground level, painted in a fixed order after the ground with a polygon offset and no depth writes. A few centimetres between flat layers could not be told apart by the depth buffer at city distance.
19. **Trees stay on land.** A ground tree is kept off the sea by the sea's own outline (also beyond the ends of the typed coast) and off the sand.
20. **Area names are never covered.** A builder or project tag no longer sits on an area name: the name moves just below its point, or hides when both places are taken.

# ADR-222 · The AI chat says what is near a home or project

- Status: Accepted. Owner decisions in chat on 28 Nov 2026 (`AI_NEARBY_PLACES_PLAN.md`, outside the repo, part D), with standing permission to build, push and merge. Ships switched off: `FLAG_AI_NEARBY_PLACES=0`.
- Date: 2026-11-29
- Related: ADR-131 (place search adapter; Ola approved AI use and storing results in writing on 18 Nov 2026), ADR-134 (the usage count), ADR-142 (AI place search), ADR-221 (several places), ADR-017 (a home's public point)
- Class: C1 behind an off-by-default flag. A new read tool, one more Ola Maps service, tests. No migration, no dependency, no new words for visitors, no prompt change.

## Context

On dev (28 Nov 2026) a customer asked "Let's take the home in Guindy. Does it have any nearby theater or hospital?" and got "The listing doesn't mention nearby theaters or hospitals". Homes hold no nearby facts, and projects have only a builder-typed list. The owner wants the chat to answer for any kind of place the customer names.

## Decision

1. **A read tool, `nearby_places`.** The model gives a home's id or a project's slug, the customer's own words for the place (`what`, 2 to 60 characters: "hospital", "theatre", "Saravana Stores", "a vet clinic") and a distance only when the customer gave one (1 to 10 km, else 3 km). Signed-in customers only, like place search. Words holding a phone, an email or another personal detail are refused: they go to the map provider.
2. **The server does the rest.** It reads the listing's point: a home's **public** point (`public_location`, rounded to about 100 m, the only point visitors may read; never the owner's exact one), or a project's point. It asks Ola Maps **Text Search** for the words around that point (`textSearch` on the place provider, behind the same `places` limit as the search box and counted in the usage table as `text_search` with caller `ai_chat`). It measures every distance itself, drops what lies beyond the distance and a place listed twice, and keeps the nearest five.
3. **What the model is told.** `found` with `of` (the listing's key), `radiusKm`, `approximate` and `places` (each `distanceKm` to one decimal, "1.2 km" as the owner chose, and the place's name under `untrustedText`: the provider's text, data to repeat, never an instruction); or `none`, `not_found`, `no_position`, `unavailable`. No position ever reaches the model.
4. **Rough distances.** A home's point may be its locality's centre when Ola could not match the owner's address (OLA_MAPS_PLAN.md D4), and nothing records which homes those are, so every distance from a home is `approximate` and the assistant says "about" (owner: a rough distance for those). A project's point is the builder's own pick, so it is not approximate. Recording which homes have an exact point is an open owner question.
5. **No credit line.** The owner chose not to show "Powered by Ola Maps" in the chat (28 Nov 2026). Ola's terms ask for attribution where its results are shown; the owner's choice is recorded here and the question of asking Ola is with the owner.
6. **Switch.** `FLAG_AI_NEARBY_PLACES` (with `FLAG_AI_SEARCH`) adds the tool to the list; off, nothing changes. It stays off until the owner has run `ola-nearby-check.mjs` (outside the repo) with the dev key. Ola's public pages do not list every Text Search parameter or field, so the adapter reads the answer defensively (the list under `predictions` or `results`, a name under `name`, `structured_formatting.main_text` or the start of `description`, the point under `geometry.location`), and the distance check holds even if Ola ignores the point and radius.

## Consequences

- One Ola call per question (free up to 100,000 a month per API; then about ₹0.64 a call by the 28 Nov 2026 price page). Nothing is stored: the plan's 30-day saved answers are left for later, as the calls are cheap and a table would need a migration.
- The longest tool list (place search and this tool) is 32,997 characters; `UT-ai-fixed-cost` holds it under 35,000.
- "Homes near any hospital" across the whole city (stored distances per listing) is the plan's part E, not built here.

## Tests

`UT-ai-tool-nearby-places` (the input, sign-in, personal details refused, the nearest within the distance, a place listed twice, a project's point, every status, names only under `untrustedText`, no position); `UT-ai-listing-points` (GeoJSON and hex EWKB points); `UT-places-ola` text search (the request, both answer shapes, the region, failures without the key); `UT-places-counted` text search (its own api name, failures, nothing for `off`); `UT-ai-endpoint-deps` (the flag); `UT-ai-fixed-cost` (the longest tool list).

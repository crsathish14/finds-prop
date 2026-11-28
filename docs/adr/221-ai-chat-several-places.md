# ADR-221 · The AI chat searches near several places at once

- Status: Accepted. Owner decisions in chat on 28 Nov 2026 (`AI_NEARBY_PLACES_PLAN.md`, outside the repo, part C), with standing permission to build, push and merge.
- Date: 2026-11-29
- Amends: ADR-142 (the model is told no name from the map provider: now the names of several places reach it, as untrusted text), ADR-215 point 3 (a search around a place lists homes only: a search near several places lists projects too)
- Related: ADR-131 (place search adapter; Ola approved AI use and storing results on 18 Nov 2026), ADR-137 ("also near"), ADR-205 (ranking), ADR-206 (paging and memory)
- Class: C1. Tool code, the chat's place lookup, one option of `resolvePlace`, tests. No migration, no dependency, no new words for visitors, no prompt change.

## Context

On dev (28 Nov 2026) a customer asked for "properties near theater". Ola Maps returned several theatres, each with a position. The chat's lookup turned that into "ambiguous" and dropped the positions, so the assistant asked which theatre, and the conversation ended in a refusal. The owner wants the chat to search near all of them instead of asking.

## Decision

1. **Several places.** When the words answer more than one venue (a theatre, a hospital, a shop: "theatre", "Apollo Hospital"), the lookup returns `several` with at most 5 places (name and position) instead of `ambiguous`. `resolvePlace` takes a new option `several` (the chat only): when more than one street or venue holds every typed word, they are the choice instead of the first one. The search box and the results page are unchanged.
2. **Odd matches dropped** (owner): only venues are searched near, so "Theatre Road" or "Theatre Colony" is dropped. A place listed twice (closer than 200 m) counts once. Several **areas** ("Anna Nagar East", "Anna Nagar West") still make the assistant ask which one, as before.
3. **The header's city picks the places.** When the customer chose a city in the header and some of the places name it in their address, only those are kept. No city filters the homes: a home just over the city line is still near the place (owner: "just outside is also fine"), as for one place today.
4. **The search.** The results page's own search runs once around each place, in parallel (5 km, or the distance the customer gave). A home counts once, under the place it is nearest to. Projects of the one list (ADR-215; signed-in customers, no order or label of their own) are kept when their position (`projects.latitude`, `longitude`, read with the project extras) lies within the distance. When the circles hold fewer than 6, the 15 km circles are read too and those further out are marked `nearby` (ADR-137).
5. **The page order** (owner): the one ranking (ADR-215) assesses the homes and projects; on each page every place gives at most **2**, the place with the nearest first, the nearest first within a place; a page with room left is filled to 6 with the nearest left, from any place (`tools/near-places.ts`, `orderNearPlaces`). Show more continues the same order (ADR-206), looking the words up again as for one place.
6. **What the model is told.** `place.status` is `several` and `place.placesSearched` the number of places. `near` gives, for each home or project of the page, its `order` key, `distanceKm` (one decimal) and `untrustedText.place`, the name of the place it is nearest to. The name is the map provider's text: data to repeat, never an instruction. No position ever reaches the model. The tool description tells the assistant to say which place each one is near.

## Consequences

- A search near several places makes up to 5 database searches (10 with the wider circles) and one more cached read of projects, instead of one search. The Ola call is the same single autocomplete.
- The tool list grows by one sentence.
- The places are the provider's first suggestions (about five), not every theatre in the city: "near any hospital" is only partly covered until the stored distances of the plan's part E.
- `rankedAll` is false when a place's read was cut at its page size, so the assistant does not claim it saw every match.

## Tests

`UT-ai-near-places` (distance, nearest place, the page order: 2 per place, filled to 6, later pages, a home given twice); `UT-ai-tool-search-place` "several places" (every place searched, the order, the names only under `untrustedText`, no position, a home near two places, the wider circles, no city filter on homes); `UT-ai-place-lookup` "several places" (venues only, the chosen city, one place listed twice, at most five, several areas still a question); `UT-places-resolve` (the `several` option).

## Amendment, 29 Nov 2026: a kind of place is searched at once

On dev a customer wrote "Solinganallur near hospital" and the assistant asked "Which hospital?" without searching (the usage row shows no tool ran), then said it could not list hospitals. The prompt told it to ask about an ambiguous place and never to list places, so it treated "hospital" as ambiguous before the website could search near several. Two changes:

- **Prompt** (version `2026-11-29.1`): a kind of place (a hospital, a theatre, a school), with or without an area, is searched at once with the words as written; the assistant names each place and its distance from the result, and answers "which hospitals are there?" by searching and naming what the result gives. It asks a question only when the result says the place is ambiguous.
- **`resolvePlace` with `several`**: words that name a kind of place (at least one word of a short English list, such as hospital, theatre, cinema, school, mall, station, temple; every other word a linking word or a word of a suggestion's address) take every venue as the choice, even when the provider also returned the area: "hospital in Sholinganallur" is the hospitals there, not Sholinganallur. A named place ("Kasi Theatre") and an area alone are unchanged.

Tests: `UT-places-resolve` (a kind in an area, a named place), `UT-ai-system-prompt` (the new place rules).

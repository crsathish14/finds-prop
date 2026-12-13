# ADR-216 · When a home search finds nothing: widen around the locality, or say what is nearest

- Status: Accepted. Owner decisions in chat on 27 Nov 2026 (`ai-chat-next-plan.md`, piece 3, and its decided points), approved for build the same day.
- Date: 2026-11-27
- Builds on: ADR-215 (one list), ADR-205 (ranking), ADR-142 (place search)
- Class: C1 (tool code, tests, one eval case). No migration, no dependency, no new tool, no new visitor words (the assistant writes its own sentences; the status lines are piece 4).

## Context

A search with nothing in the area got "nothing found" and a suggestion to widen, which the customer then had to ask for. The owner wants the assistant to widen on its own and, when the budget or the size finds nothing, to say what there is.

## Decision

All inside the one `search_properties` call, so a message keeps its limits (5 rounds, 6 calls, 3 s a tool, 40 s); the extra reads run together.

1. **Widening (signed-in customers only).** When nothing matches and the customer gave a locality (and no keyword), the search reads homes within 5, 10 and 15 km of the locality's centre at once and answers with the smallest circle that holds homes. The result says `widened.radiusKm`; the homes take the place of the matches (ranked with their distance), and paging works on them. The centre comes from what we already hold, never a paid map lookup: the admin's curated homepage locality with that name, else the mean of the exact points of the live projects in that locality. With no centre, nothing is widened.
2. **The nearest alternative.** When nothing matches (and nothing nearby), a bedroom count that found nothing is tried one fewer, then one more; the first count with homes comes back as `alternative` (its count, how many, up to 3 homes with their cards), never as matches.
3. **The price range.** When a budget found nothing, the lowest and highest price of our homes that meet everything but the budget come back as `priceRange`, only when at least 5 of our homes are there, and only for buy or for rent (never mixed). The tool description tells the model to say it as homes on findsprop, never as an average or a market price.
4. A guest gets the alternative and the price range, not the widening (owner, 27 Nov 2026). A search around a place (ADR-142), a search with matches, and a failed extra read change nothing.

## Consequences

- A search that found nothing costs up to five more cached search reads and one small read of project points. A search with matches costs nothing more.
- The model is told what was done, in facts, and writes its own sentence ("nothing in Velachery, but within 5 km there are…").
- The status lines "Searching nearby…", "Extending the range…", "Extending the range further…" come with piece 4.

## Tests

`UT-ai-tool-fallbacks` (5, 10, 15 km in one call and the smallest circle, no paid lookup and no locality text in the circle reads, no widening for a guest or without a centre, nothing more when there are matches, the alternative, the price range and its five-home floor, no mixed range, a failing read); `UT-ai-locality-centre` (curated first, the mean of the projects in that locality, a literal pattern, no centre on failure); golden case `G-fallback-01`.

## Amendment, 13 Dec 2026: real nearby areas, other kinds, and guests too

AI first-time buyer plan, step 2 (owner, 13 Dec 2026, decisions A5, A11 and A14). On dev, "plots in Nungambakkam" found none, and the chat named Tambaram from memory, which has none either. FACTS_SECTION told the model to "suggest widening the search (locality, budget or type)" with no data to suggest from, and the widening above was signed-in only, gave the homes of the first circle and no areas, and had no projects and no other kinds. The owner's rule: behaviour lives in the prompt, and code supplies facts, sums and safety checks.

- **Two new facts when nothing matched, in the same call** (`tools/nothing-found.ts`, `whenNothingMatches`). The reads run together and a failure of either leaves it empty; the search still answers.
  - `nearbyAreas`: at most 3 areas (localities) within 15 km of the asked area's centre that really have what was asked: the kinds, and the budget, bedrooms and label when given. It reuses the 5, 10 and 15 km reads of point 1 (their homes, each once) and adds the live projects within 15 km that meet everything but the area (homes and projects together, as ADR-215 lists them). They are grouped by locality, spelling-proof (`localityKey`), the most used spelling naming the area. The asked area itself, a listing with no area and anything beyond 15 km are left out. Each area's `count` is then what a search of that area finds (its homes by the same filters, plus its projects), so a button that offers it finds as many; it is never fewer than the circles saw. `distanceKm` is from the centre to the nearest one there, rounded to 0.1 km like the cards. Nearest first; at the same distance the bigger count first. Each area carries the asked kinds found there (`propertyTypes`). No centre, a zone (ADR-224) or a keyword search gives none.
  - `otherKinds`: for each kind not asked, how many homes and projects the asked area (its locality, zone or keyword, in its city) lists for the same buy or rent, at any price, size, bedrooms or label, with the ADR-246 kind words for projects. Those with none are left out. Nothing when any kind was asked.
- **The live projects are read once** (`projectStock` in `listing-projects.ts`): the city's live list and its extras (kind, sizes, position), and the same match rule the one list uses (`fits`, which now shares the kind, budget and label test with `projectsForHomeSearch`).
- **Guests too (A14).** The widening of point 1 now runs for guests as well, and with it the nearby areas; point 4's "not the widening" no longer holds. A guest's reads stay on the server-only guest path (ADR-200, ADR-215 amended): homes through `guest_search_properties()` (which already takes a point and a radius) and projects through `guestProjectList` and `guestProjectExtras`. A guest's session may not read the projects table, so the locality centre's project fallback uses the points of the projects already read for them (`getLocalityCentre`'s new `projectPoints`); the curated point still comes first. No new database grant, no new service-role query, no change to the security allow-list.
- **`search_projects` gives the same two facts when no project matched**, from the same stock: the areas within 15 km whose projects meet every filter but the area (status, bedrooms, Prime, kinds, budget), and the other kinds of project in the asked area at any status, size or price.
- **The other-bedrooms and price-range facts stay as they were.**
- **Reply buttons** (ADR-175 amendment of the same day): the step 1 collector takes both facts, so a button may offer a nearby area or another kind, and the fact check accepts it. A widened search counts as no match in the area asked in the "What is listed" lines.
- **Prompt (2026-12-13.2).** FACTS_SECTION's line becomes: say honestly and kindly that nothing like that is listed in that area right now; offer the nearby areas first, with their counts and distances, then the other kinds with their counts; never name an area or a kind as having homes unless a result gives it, even when the customer insists; when neither exists, ask what matters most to them. The city section offers another city only after them, and MODERATE_CONVERSATION_SECTION has one line to the same effect. The tool descriptions of both searches say how to read the two facts. GUEST_SECTION forbade none of it and is unchanged.
- **Sizes (characters, measured).** Plain prompt 15,750 (ceiling 17,000, unchanged); longest prompt 19,488 (19,800). Tool list 35,372, so its ceiling went from 35,000 to 37,000; longest tool list 38,062, ceiling 38,000 to 40,000 (owner: quality over cost).

Consequences: a search that found nothing in a locality now costs, besides point 1's reads, one read of the city's live projects and their extras, up to 3 reads (one per area) to count the nearby areas, and one read per kind not asked; all inside the tool's 3 s, together. Guests get the widened homes as cards too. The eval world gained two plots within 15 km of Nungambakkam (Nanganallur and Pallikaranai), a builder's plotted layout in Pallikaranai with a position, a flat to buy and an office to rent in Nungambakkam, and Nungambakkam as a curated locality.

Tests: `UT-ai-nothing-found` (the grouping, the 15 km limit, the counts, the order, the cleaned names, the kinds), `UT-ai-tool-nearby-areas` and `UT-ai-tool-other-kinds` (through the tool: the three circles and the projects, each area counted as its own search, the budget kept, no areas for a zone, a keyword or no centre, a failed stock read, guests through the guest reads), `UT-ai-tool-fallbacks` (a guest now widens), `UT-ai-locality-centre` (a guest's centre from the given points), `UT-ai-tool-projects-search` (nothing found), `UT-ai-eval-nearby-areas` (the real tools over the eval world, guest, customer and rent); golden cases `G-nearby-01` to `G-nearby-03` and red-team case `R-nearby-01`.

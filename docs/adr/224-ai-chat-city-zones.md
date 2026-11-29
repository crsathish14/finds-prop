# ADR-224 · The AI chat searches a part of a city ("South Chennai")

- Status: Accepted. Owner in chat, 29 Nov 2026 ("start now"): zones in code for Chennai now, one function to read them, a table the admin edits when more cities come. The areas of each zone are a **draft awaiting the owner's approval**.
- Date: 2026-11-29
- Related: ADR-204 (the city filter), ADR-205 (ranking), ADR-215 (one list of homes and projects), ADR-216 (when nothing matches)
- Class: C1. A list in code, the chat's reads, tool descriptions, tests. No migration, no dependency, no new words for visitors.

## Context

On dev a customer asked "how much is a 3 bhk in South Chennai?". The listings know only a city (Chennai) and an area (Velachery, Adyar). No listing's locality is "South Chennai", so the rate tool counted nothing and the assistant asked which part of the city was meant. Customers name parts of a city all the time: South Chennai, OMR, ECR.

## Decision

1. **Zones in code** (`src/config/zones.ts`): for each zone its city key, its name, other names ("Old Mahabalipuram Road", "தென் சென்னை"; a direction alone such as "south" counts only when the city is known) and its listed areas. An area may sit in more than one zone (Perungudi is in South Chennai and OMR). Chennai only for now: South Chennai, OMR, ECR, Central Chennai, West Chennai, North Chennai.
2. **One way in** (`src/features/ai-chat/zones.ts`): `getZones()` gives the list, `findZone()` names the zone in a customer's words, `inZone()` says whether a listing's locality is one of a zone's areas (whole words: "Anna Nagar East" is Anna Nagar). Nothing else reads the list.
3. **Homes** (`tools/zone-search.ts`, `readHomes`): when the locality (or, by mistake, the city) names a zone, the results page's own search runs with the zone's areas as keywords joined by "or", in as few reads as fit the search's 120-character keyword, together, in the zone's city. The homes are merged, kept only when their own locality is one of the areas (a keyword also reads the title), counted once, and sorted again as asked. A keyword of the customer's own is kept as one read, then kept to the areas. Any other search reads exactly as before. `search_properties` (and its fallbacks and the near-miss home) and `area_rates` read homes this way; a zone is never widened around a centre and its name is never tried as a keyword.
4. **Projects**: `search_projects`, the projects of a home search and `area_rates` keep a project when its locality is one of the zone's areas.
5. **Tool descriptions** say a locality may be a part of the city as the customer named it, which searches every area in it.

## Later: more cities

The list moves to a table (city, zone, other names, areas) with an admin screen like the other managers, and `getZones()` reads it (cached). The searches and the assistant do not change. A city with no zones keeps working as before: the assistant asks for an area.

## Consequences

- A zone search makes two to three reads instead of one (South Chennai's 20 areas fit in two keywords of 120 characters).
- The total of a zone search is the reads' totals less the homes read that lie outside the zone; when a read was cut at its page size, homes outside the zone among the unread ones are still counted. The answer never claims an exact count beyond `total` as the search gives it.
- The zone lists are the owner's to approve; until then they are a draft in code.

## Tests

`UT-ai-zones` (naming a zone, a direction only with its city, other cities, areas as whole words, the list's shape); `UT-ai-zone-search` (the keywords, merged and sorted reads, a zone put in the city, a keyword of the customer's own, a failed read, an ordinary search unchanged); `UT-ai-tool-search` (a zone read area by area, its name never tried as a keyword); `UT-ai-tool-search-projects` (a zone's projects).

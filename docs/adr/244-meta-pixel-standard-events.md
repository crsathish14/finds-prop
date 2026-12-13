# ADR-244 · Meta Pixel standard events

- Status: Accepted. Owner in chat, 12 Dec 2026 (with ADR-243): events carry price and city; advanced matching stays off; the Conversions API follows for Lead and Schedule with the same event id.
- Date: 2026-12-12
- Amended by: ADR-245 (the Conversions API sends the same Lead and Schedule from the server, with the same event id, only after Accept).
- Amends: ADR-243 (the Meta Pixel behind the same consent), its consequence "standard events ... are later changes".
- Related: ADR-230 (Google Analytics with consent), ADR-225 (one enquiry a day), ADR-128 (the chat's confirm card)
- Class: C1. No database change, no new words; client trackers and one attribute on the real Call and WhatsApp links.

## Context

ADR-243 put the Pixel on the public and chat pages, counting page views only. Marketing's retargeting and lookalike audiences work better from what people did: which home or project they looked at, what they searched for, and whether they called, enquired or booked a visit.

## Decision

1. **Only after Accept, only with the Pixel.** Every event goes through one helper in `src/features/analytics/events.ts` that does nothing before the visitor accepted or after they refused, and keeps nothing. Just after Accept the Pixel's script may not have run yet, so an event waits for it at most 10 seconds (at most 20 events); where no Pixel id is set (dev, preview, CI) the wait ends with nothing sent.
2. **Typed helpers, no free text.** Each event has its own helper, so a caller can hand over only the code's facts: a public id (a home's short id, a project's slug), a type, a category, a price, a city name from the database or the city list. No name, phone, email, typed search words, place text or chat text can reach Meta. Advanced matching stays off; `fbq('track', ...)` never gets user data.
3. **The events and where they fire:**
   - `ViewContent`: the home page `/resale-and-rent/[slug]` (`content_ids` [short id], `content_type` property, `content_category` sale or rent, `property_type`, `value` the price or the rent a month, `currency` INR, `city`) and the project page `/projects/[slug]` (`content_ids` [slug], `content_type` project, `content_category` the property type or "project", `value` only when the price is the basic or all-inclusive price or a rent a month; a price per square foot is not sent; `city` since 12 Dec 2026, see the note below). Once per page, the moment the visitor accepts if they answer on that page.
   - `Search`: `/resale-and-rent` (the header's city, and the listing type, property type, bedrooms and budget picked from lists; never the keyword, the locality text or the picked place's label) and `/projects` (the header's city). Again only when the filters change; sort, view and paging do not count.
   - `Contact`: a press on a real Call or WhatsApp link: the project page's row and phone bar (for a visitor signed in with a phone; a guest's buttons only open the sign-in and do not count), and an agent's or builder's shown number. The links carry `data-meta-contact`, `data-meta-type` and, on a project, `data-meta-id` (the slug), and one click watcher mounted with the Pixel reads them. The number itself is never read.
   - `Lead`: the server said an enquiry was received: the home's enquiry form (card and phone sheet), the project's form with "Enquiry", and the chat's confirm card for an enquiry.
   - `Schedule`: the server said a site visit was received: the project's form with "Site visit", and the chat's confirm card for a visit.
4. **Event id for the Conversions API.** `Lead` and `Schedule` are sent with `{ eventID }` set to the form's own idempotency key (a `crypto.randomUUID()` made in the browser when the form opens). The server actions (`sendEnquiry`, `submitProjectLead`, `confirmChatProposal`) already receive that key, so the Conversions API change can send the same event from the server with `event_id` = the key and Meta counts it once. Nothing is built on the server here.
5. **Google Analytics unchanged.** There were no GA4 events for these actions to reuse (only the 3D view's); GA4 gets no new events here.

## Consequences

- ~~Project events have no `city`~~ Done 12 Dec 2026 (see the note below).
- A visitor who accepts on a page after pressing a button there loses that one press; later presses count.
- The Conversions API change must use the idempotency key unchanged as `event_id`, and the same event names.

## Note, 12 Dec 2026: the project's city

The project page's `ViewContent` now sends `city` too, the same way the home page does. Migration `20261212150000_public_project_city.sql` adds `city` (the public `projects.city` column, the city's name as the builder or the admin wrote it, never an address) to `public_project()`; every other key, the row rule and the grants stay as they were. The page reads it as optional: before the migration runs, the read has no `city` and the event leaves it out, as before. No personal data, no new words, advanced matching still off.

`Lead` and `Schedule` stay as they are: they carry only the type and the public id (a home's ones carry no city either), so adding the city would touch the forms, the three server actions and the Conversions API's closed `custom_data` type (ADR-245). Not done here.

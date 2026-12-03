# ADR-232 · Projects in the home page rows "Featured homes" and "Newest on findsprop"

- Status: Accepted. Owner in chat, 3 Dec 2026: asked for projects posted by builders and agents, for sale or rent, in both rows, and chose the recommended answers: projects and homes mixed in one row, newest first; the rows keep their sizes (6 and 8); the existing project card is used; "View all" is unchanged; Save and Compare stay on homes only; guests (not signed in) see a project's price, sizes and place in these rows as they already do for homes; every approved, published project is shown (a residential project has no sale or rent value because it is for sale; only a commercial one is "for rent" or "for sale").
- Date: 2026-12-03
- Related: ADR-171 (login wall on lists), ADR-231 (the builder's page), the featured dates (migration `20261127110000`), ADR-208 (Prime projects)
- Class: C2 (a migration: one new database function)

## Context

The two rows read `home_properties()`, which gives homes only. Projects reached the home page only as developer cards in "New launches". Featured is a paid placement: the admin turns the Featured flag on for a builder, an agent or a person after payment, with start and end dates (an agent and a builder are the same kind of account, `builders.kind`).

## Decision

1. **`home_projects(p_kind, p_city)`**, the twin of `home_properties()`: `featured` gives the live projects that carry the Featured flag (newest first, at most 6), `newest` the newest live projects (at most 8); both narrowed to the header's city when one is given. Live means approved, published and owned by an active builder or agent. It gives only what a project card draws plus the date the project was created (a project has no approval date), never a phone, an email or the owner's account. Visitors who are not signed in may run it: it is a small fixed set like the homes' rows, not a list the login wall closes.
2. **The page mixes the two reads**: it takes the homes and the projects of a row, orders them newest first (a home by its publish date, a project by its creation date) and keeps the first 6 (Featured) or 8 (Newest). A row whose project read fails still shows homes, and the other way round; with neither, the row is left out as before.
3. **Cards:** a home keeps the property card with Save and Compare; a project uses the project card (Prime badge from the admin's amounts, as on the projects page) without them.
4. **Cache:** the rows refresh when a home or a project is approved or changed (the listings and home-projects tags).
5. "View all" on Featured homes still goes to the homes results (`/properties?label=featured`); projects keep "See all projects". No new visitor text.

## Consequences

- Tests: `supabase/tests/home_projects.test.sql` (12 checks: who is in each row, order, city, sizes 6 and 8, no phone or email, an unknown kind is refused); the two grant lists name the function; unit tests for the merge and for a failed read.
- A paid Featured project and a paid Featured home compete for the same six places, newest first. If one kind should win, that is a later decision.
- The projects page and the AI search are not changed.
- Rollback: drop the function in a new migration and revert the page change; nothing stored is touched.
- Production: the migration reaches production only through the release workflow. The featured-dates migration (`20261127110000`) must be on production for the flag to expire there.

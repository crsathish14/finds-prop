# ADR-231 · The builder's own public page, the twin of the agent's page

- Status: Accepted. Owner in chat, 3 Dec 2026: asked for "a dedicated builder page as agent does", and chose the recommended answers: a "Show contact" control with the same sign-in and verified-phone rule as the agent's page, the builder's website link, links to the page from the developer card and from the developer on a project, the address `/builders/[id]`, and no "Recommended builders" row on the home page.
- Date: 2026-12-03
- Related: ADR-171 (login wall on lists), the recommended-agents change of 26 Nov 2026 (migrations `20261126160000_public_agents` and `20261127100000_agent_listings`), ADR-179 (builder spotlight fields), ADR-191 (sponsored builders)
- Class: C2 (a migration: three new database functions). No new dependency, no new table or column.

## Context

A builder and an agent are the same kind of account: a `builders` row, told apart only by `builders.kind` (`builder` or `agent`), which the admin alone sees. An agent has a public page at `/agents/[id]`; the three functions behind it answer only `kind = 'agent'`, so a builder has no page. A builder shows up only as a developer card in "New launches", and the developer's name on a project page is plain text.

## Decision

1. **Three new functions, the twins of the agent's, answering only `kind = 'builder'` and an active builder** (anything else gives no page, no listings and no phone):
   - `public_builders(p_id)`: name, tagline, description, picture paths, website, year started, projects delivered, the number of live listings and the commonest four localities. Never the phone or the email.
   - `builder_listings(p_id)`: up to six newest approved homes they own and six approved, published projects (featured first, then newest), with only what a card draws.
   - `builder_contact(p_id)`: the phone, for a signed-in caller with a verified phone only (error 42501 otherwise); the number is never in a page.
     The agent functions are not changed, so nothing about the agent's page moves.
2. **Grants:** `public_builders` and `builder_listings` to visitors, signed-in people and the server; `builder_contact` to signed-in people and the server only. These are small fixed sets for one builder, so they are not lists the login wall (ADR-171) closes, like the agent's.
3. **The page** (`/builders/[id]`, in the app change that follows this one) is the agent's page with the builder's facts: logo, name, tagline, about, years in business, projects delivered, live listings, localities, website link and "Show contact", then the builder's projects and homes. It is not found for an id that is no active builder, except that an active agent's id goes on to `/agents/[id]` (a link made without knowing the kind of account, such as the developer on a project, still lands on a page).
4. **Links to it** come from the developer card, the developer name on a project and on the project cards. No home page row.
5. **Words** for the page are new visitor text and go to the owner for approval in the app change.

## Consequences

- Tests: `supabase/tests/public_builders.test.sql` (19 checks: what is public, the counts, an agent and a switched-off builder give nothing, the phone only to a verified caller); the two grant lists (`function_grants.test.sql`, `public_projections.test.sql`) name the three functions.
- The generated types gain the three functions (written by hand, as before; CI compares them with the real ones).
- A builder's website, year started and projects delivered, which the builder already gives for the home page spotlight, become readable by visitors on this page; the phone and the email do not.
- Rollback: nothing is destructive. Drop the three functions in a new migration; the page then shows "not found".
- Production: the migration reaches production only through the release workflow, as every migration does.

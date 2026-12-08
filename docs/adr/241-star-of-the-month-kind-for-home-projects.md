# ADR-241 · A "star" kind for home_projects(): every Featured project, up to 12

- Status: Accepted. Owner in chat, 8 Dec 2026: the home page gets a section "Star of the month" (title "Star of December" in December) that shows all the Featured projects, not only the 6 of the "Featured" row; chose "all featured projects", capped at 12 so a long list cannot flood the home page; the migration is pre-approved and goes in its own PR first, the page comes after it.
- Date: 2026-12-08
- Related: ADR-232 (projects in the home rows, `home_projects()`), the featured dates (migration `20261127110000`)
- Class: C2 (a migration: the body of one database function changes)

## Context

`home_projects(p_kind, p_city)` (migration `20261203110000`) answers `'featured'` (at most 6) and `'newest'` (at most 8). A section for all the Featured projects, paid placements, cannot be built on a list that stops at 6.

## Decision

1. **A third kind, `'star'`.** The same rows as `'featured'` with the same rules: approved, published, the builder or agent active, the Featured flag set, newest first (`created_at desc, slug`), narrowed to the header's city by `city_key`. The only difference is the size: at most 12 (the owner's cap).
2. **Nothing else changes.** `'featured'` (6) and `'newest'` (8) answer as before; an unknown kind is still the error `home.invalid_kind` (`22023`); the JSON shape (`slug`, `name`, `project_status`, `offer_type`, `price`, `price_type`, `bhk_options`, `locality`, `city`, first `images` only, `featured`, `created_at`, `builders {id, name}`) is the same; it is still `security definer` with `set search_path = ''`, executable by `anon`, `authenticated` and `service_role` and by nobody else. It is the same signature, so the migration is a `create or replace function` (`20261208120000`).
3. **The city is applied before the cap**, so a city whose Featured projects are older than 12 projects elsewhere still shows them.
4. **The reader in TypeScript is not part of this change**; the page change that shows the section follows it.

## Consequences

- Tests: `supabase/tests/home_projects.test.sql` grows from 12 to 25 checks (star holds exactly the live Featured projects, leaves out plain, unapproved, unpublished and inactive-builder projects, honours the city, is newest first, stops at 12 with 13 and 14 projects, and `'featured'` still stops at 6).
- Types: the function returns `jsonb` and its signature is unchanged, so `src/types/database.ts` does not change.
- Rollback: nothing is destroyed; a new migration restores the body of `20261203110000`.
- Production: the migration reaches production only through the release workflow. Until then the page must not ask for `'star'` there (production would answer `home.invalid_kind`).

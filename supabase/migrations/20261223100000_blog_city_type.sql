-- ADR-263: an article may name a city and a kind of property (blog layout, step 2).
-- Rules: ADR-143 (Blog), ADR-017 (public columns are named), ADR-262 (article layout). The side rail of an article
-- (a later change) turns the two values into links to the search page, such as "Flats in Chennai". No city means no links.
-- What this adds, on public.blog_posts:
--   1. `city_key` (nullable): the key of a row of public.cities, the same key the header city picker and the search
--      function's `p_city` use (`city_key()` spelling: lower case, letters and digits). A foreign key keeps it to a real
--      city. If the city row were ever removed, the article keeps working and simply has no city (on delete set null).
--   2. `property_type` (nullable): one of the five kinds the search page accepts (`PROPERTY_TYPES` in
--      src/config/search-options.ts; the same list `search_properties(p_property_type)` and properties.property_type check).
--   3. Both are readable like every other public column (the article page reads them as a visitor) and the admin may
--      change them. They are not given to INSERT: a new article starts without them and the editor's save sets them
--      (the same as the summary and the tags).
--   4. The audit trigger's "did anything change" test lists the columns it watches, so it is made again with the two new
--      ones; otherwise a save that only changed the city would not be recorded.
-- Row policies are unchanged (the table's policies are per row, not per column). No function reads a column list of
-- blog_posts, so none drops the new columns: search_blog_posts returns its own named columns and is unchanged.
-- Rollback note: nothing is destructive (two nullable columns). Fix forward with a new migration.

alter table public.blog_posts
  add column city_key text references public.cities (key) on update cascade on delete set null,
  add column property_type text
    check (property_type in ('apartment', 'villa', 'house', 'plot', 'commercial'));

comment on column public.blog_posts.city_key is 'Optional: the city whose homes the article links to (public.cities.key).';
comment on column public.blog_posts.property_type is 'Optional: the kind of property the article links to (the search page''s kinds).';

-- The foreign key's delete/update check.
create index blog_posts_by_city on public.blog_posts (city_key) where city_key is not null;

grant select (city_key, property_type) on table public.blog_posts to anon, authenticated;
grant update (city_key, property_type) on table public.blog_posts to authenticated;

drop trigger blog_posts_audit_update on public.blog_posts;
create trigger blog_posts_audit_update
  after update on public.blog_posts
  for each row
  when ((
    old.slug, old.title, old.excerpt, old.body, old.cover_path, old.cover_alt, old.category_id, old.tags,
    old.author_name, old.status, old.published_at, old.seo_title, old.seo_description, old.deleted_at,
    old.city_key, old.property_type
  ) is distinct from (
    new.slug, new.title, new.excerpt, new.body, new.cover_path, new.cover_alt, new.category_id, new.tags,
    new.author_name, new.status, new.published_at, new.seo_title, new.seo_description, new.deleted_at,
    new.city_key, new.property_type
  ))
  execute function public.audit_blog_posts();

-- S8-T04 authorization verification, part 1: the database matrix (ADR-125).
-- Tests: DB-RLS-matrix, DB-RLS-grants, DB-RLS-inventory.
-- Three layers over every public table, written from the policy table in plan 07 section 5:
--   1. the privileges each client role holds (anon, authenticated, service_role) on each table;
--   2. which of the known rows each of seven people can see: a visitor, two customers (A and B, both with a verified
--      phone), two active builders (A and B), an inactive builder (C) and the admin;
--   3. which writes each of them can make (a change that would succeed for the right person is tried, so a refusal is
--      the policy's and not a typing mistake). A write that fails for any reason, or changes no row, is "no".
-- The tables are also compared with the list below, so a new public table cannot ship without a row in the matrix.
-- The fixtures are the only rows the matrix looks at (each is found by its own id), whatever else the database holds.
begin;

-- Who is acting. `become` switches to a person (and back to the test's own role with 'postgres').
create function pg_temp.become(who text) returns void
language plpgsql
as $$
declare
  claims text;
begin
  reset role;
  claims := case who
    when 'anon' then ''
    when 'postgres' then ''
    when 'ca' then '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated", "phone": "919100000001"}'
    when 'cb' then '{"sub": "00000000-0000-4000-8000-0000000000c2", "role": "authenticated", "phone": "919100000002"}'
    when 'ba' then '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}'
    when 'bb' then '{"sub": "00000000-0000-4000-8000-0000000000b2", "role": "authenticated"}'
    when 'bc' then '{"sub": "00000000-0000-4000-8000-0000000000b3", "role": "authenticated"}'
    when 'ad' then '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}'
  end;
  perform set_config('request.jwt.claims', claims, true);
  if who = 'anon' then
    set local role anon;
  elsif who <> 'postgres' then
    set local role authenticated;
  end if;
end;
$$;

-- The names used in the cases below stand for the fixtures' ids.
create temp table alias (name text primary key, value text not null);
insert into alias values
  ('{uAD}', '00000000-0000-4000-8000-0000000000ad'), ('{uC1}', '00000000-0000-4000-8000-0000000000c1'),
  ('{uC2}', '00000000-0000-4000-8000-0000000000c2'), ('{uB1}', '00000000-0000-4000-8000-0000000000b1'),
  ('{uB2}', '00000000-0000-4000-8000-0000000000b2'), ('{uB3}', '00000000-0000-4000-8000-0000000000b3'),
  ('{p1}', '00000000-0000-4000-9000-000000000001'), ('{p2}', '00000000-0000-4000-9000-000000000002'),
  ('{p3}', '00000000-0000-4000-9000-000000000003'), ('{p4}', '00000000-0000-4000-9000-000000000004'),
  ('{m1}', '00000000-0000-4000-aa00-000000000001'), ('{m2}', '00000000-0000-4000-aa00-000000000002'),
  ('{e1}', '00000000-0000-4000-e100-000000000001'), ('{e2}', '00000000-0000-4000-e100-000000000002'),
  ('{e3}', '00000000-0000-4000-e100-000000000003'),
  ('{BA}', '00000000-0000-4000-b000-000000000001'), ('{BB}', '00000000-0000-4000-b000-000000000002'),
  ('{BC}', '00000000-0000-4000-b000-000000000003'),
  ('{pr1}', '00000000-0000-4000-c000-000000000001'), ('{pr2}', '00000000-0000-4000-c000-000000000002'),
  ('{pr3}', '00000000-0000-4000-c000-000000000003'), ('{pr4}', '00000000-0000-4000-c000-000000000004'),
  ('{pr5}', '00000000-0000-4000-c000-000000000005'),
  ('{u1}', '00000000-0000-4000-d000-000000000001'), ('{u2}', '00000000-0000-4000-d000-000000000002'),
  ('{u3}', '00000000-0000-4000-d000-000000000003'),
  ('{t1}', '00000000-0000-4000-e200-000000000001'), ('{t2}', '00000000-0000-4000-e200-000000000002'),
  ('{l1}', '00000000-0000-4000-a000-000000000001'), ('{l3}', '00000000-0000-4000-a000-000000000003'),
  ('{f1}', '00000000-0000-4000-f100-000000000001'), ('{f2}', '00000000-0000-4000-f100-000000000002'),
  ('{ci1}', '00000000-0000-4000-f000-000000000001'), ('{fs1}', '00000000-0000-4000-d100-000000000001'),
  ('{cl1}', '00000000-0000-4000-d200-000000000001'),
  ('{bp1}', '00000000-0000-4000-c400-000000000001'), ('{bp2}', '00000000-0000-4000-c400-000000000002'),
  ('{bp3}', '00000000-0000-4000-c400-000000000003'),
  ('{jp1}', '00000000-0000-4000-c600-000000000001'), ('{jp2}', '00000000-0000-4000-c600-000000000002'),
  ('{jp3}', '00000000-0000-4000-c600-000000000003'), ('{jp4}', '00000000-0000-4000-c600-000000000004');

create function pg_temp.fill(stmt text) returns text
language plpgsql
as $$
declare
  one record;
begin
  for one in select name, value from pg_temp.alias loop
    stmt := replace(stmt, one.name, one.value);
  end loop;
  return stmt;
end;
$$;

-- ad is the reserved admin; c1 and c2 are customers with a verified phone; b1 and b2 are active builders and b3 an
-- inactive one.
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000ad', 'support@drizzlemarketings.com', now()),
  ('00000000-0000-4000-8000-0000000000b1', 'a@builders.example', now()),
  ('00000000-0000-4000-8000-0000000000b2', 'b@builders.example', now()),
  ('00000000-0000-4000-8000-0000000000b3', 'c@builders.example', now());
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000c1', '919100000001', now()),
  ('00000000-0000-4000-8000-0000000000c2', '919100000002', now());
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-0000000000b1', 'builder'),
  ('00000000-0000-4000-8000-0000000000b2', 'builder'),
  ('00000000-0000-4000-8000-0000000000b3', 'builder');
insert into public.builders (id, user_id, email, name, active) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-8000-0000000000b1', 'a@builders.example', 'Builder A', true),
  ('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-8000-0000000000b2', 'b@builders.example', 'Builder B', true),
  ('00000000-0000-4000-b000-000000000003', '00000000-0000-4000-8000-0000000000b3', 'c@builders.example', 'Builder C', false);

-- Listings: p1 (customer A, approved, two photos), p2 (A, draft, one photo), p3 (customer B, approved), p4 (B, pending).
create function pg_temp.new_listing(listing uuid, owner uuid, listing_status text default 'draft') returns uuid
language sql
as $$
  insert into public.properties (
    id, owner_id, status, listing_type, property_type, title, description, price, area_sqft,
    locality, city, state, pincode, address
  ) values (
    listing, owner, listing_status, 'sale', 'apartment', 'Sea view apartment',
    'A bright two bedroom flat near the sea.', 8500000, 950, 'Adyar', 'Chennai', 'Tamil Nadu',
    '600020', '12 Beach Road'
  ) returning id
$$;
select pg_temp.new_listing('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-8000-0000000000c1');
select pg_temp.new_listing('00000000-0000-4000-9000-000000000002', '00000000-0000-4000-8000-0000000000c1');
select pg_temp.new_listing('00000000-0000-4000-9000-000000000003', '00000000-0000-4000-8000-0000000000c2', 'approved');
select pg_temp.new_listing('00000000-0000-4000-9000-000000000004', '00000000-0000-4000-8000-0000000000c2', 'pending');
insert into public.listing_media (id, listing_id, storage_path, mime, bytes, width, height, position) values
  ('00000000-0000-4000-aa00-000000000001', '00000000-0000-4000-9000-000000000001', 'matrix/p1-one.webp', 'image/webp', 50000, 1600, 1200, 0),
  ('00000000-0000-4000-aa00-000000000003', '00000000-0000-4000-9000-000000000001', 'matrix/p1-two.webp', 'image/webp', 50000, 1600, 1200, 1),
  ('00000000-0000-4000-aa00-000000000002', '00000000-0000-4000-9000-000000000002', 'matrix/p2-one.webp', 'image/webp', 50000, 1600, 1200, 0);
-- p1 goes through review to approved, as a real listing does.
update public.properties set status = 'pending' where id = '00000000-0000-4000-9000-000000000001';
update public.properties set status = 'approved' where id = '00000000-0000-4000-9000-000000000001';

-- Enquiries: e1 (customer B to A's listing p1), e2 (A to B's listing p3), e3 (builder A to B's listing p3).
insert into public.enquiries (id, property_id, user_id, name, phone) values
  ('00000000-0000-4000-e100-000000000001', '00000000-0000-4000-9000-000000000001', '00000000-0000-4000-8000-0000000000c2', 'Matrix One', '9841000001'),
  ('00000000-0000-4000-e100-000000000002', '00000000-0000-4000-9000-000000000003', '00000000-0000-4000-8000-0000000000c1', 'Matrix Two', '9841000002'),
  ('00000000-0000-4000-e100-000000000003', '00000000-0000-4000-9000-000000000003', '00000000-0000-4000-8000-0000000000b1', 'Matrix Three', '9841000003');
-- Saved homes: customer A saved p3, customer B saved p1.
insert into public.saved_properties (user_id, property_id) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-9000-000000000003'),
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-9000-000000000001');

-- Projects: pr1 (builder A, live), pr2 (A, pending), pr3 (B, live), pr4 (C, pending: C is inactive), pr5 (B, pending).
insert into public.projects (id, slug, name, builder_id, locality, moderation, published, moderated_at) values
  ('00000000-0000-4000-c000-000000000001', 'matrix-one', 'Matrix One', '00000000-0000-4000-b000-000000000001', 'OMR Navalur', 'approved', true, now()),
  ('00000000-0000-4000-c000-000000000003', 'matrix-three', 'Matrix Three', '00000000-0000-4000-b000-000000000002', 'Adyar', 'approved', true, now());
insert into public.projects (id, slug, name, builder_id, locality, moderation, published) values
  ('00000000-0000-4000-c000-000000000002', 'matrix-two', 'Matrix Two', '00000000-0000-4000-b000-000000000001', 'Adyar', 'pending', false),
  ('00000000-0000-4000-c000-000000000004', 'matrix-four', 'Matrix Four', '00000000-0000-4000-b000-000000000003', 'Adyar', 'pending', false),
  ('00000000-0000-4000-c000-000000000005', 'matrix-five', 'Matrix Five', '00000000-0000-4000-b000-000000000002', 'Adyar', 'pending', false);
insert into public.project_units (id, project_id, unit_number) values
  ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-c000-000000000001', 'A-1'),
  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-c000-000000000002', 'B-1'),
  ('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-c000-000000000003', 'C-1');
insert into public.project_price_trends (id, project_id, month, price_per_sqft) values
  ('00000000-0000-4000-e200-000000000001', '00000000-0000-4000-c000-000000000001', '2026-10-01', 9000),
  ('00000000-0000-4000-e200-000000000002', '00000000-0000-4000-c000-000000000002', '2026-10-01', 9000);
insert into public.project_leads (id, project_id, kind, name, phone) values
  ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-c000-000000000001', 'enquiry', 'Matrix Lead One', '9841000011'),
  ('00000000-0000-4000-a000-000000000003', '00000000-0000-4000-c000-000000000003', 'enquiry', 'Matrix Lead Three', '9841000013');
insert into public.project_events (project_id, event_type, visitor_hash) values
  ('00000000-0000-4000-c000-000000000001', 'view', repeat('1', 40)),
  ('00000000-0000-4000-c000-000000000003', 'view', repeat('3', 40));
-- Saved projects: customer A saved pr3, customer B saved pr1.
insert into public.saved_projects (user_id, project_id) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-c000-000000000003'),
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-c000-000000000001');
-- What the chat remembers (ADR-249): customer A agreed and has one need.
insert into public.customer_search_needs (user_id, consented_at, city) values
  ('00000000-0000-4000-8000-0000000000c1', now(), 'Chennai');

-- Forms, a CRM connection with a secret, a submission and a log line, a setting, and the service-only tables.
insert into public.forms (id, name, slug, kind, active) values
  ('00000000-0000-4000-f100-000000000001', 'Matrix form', 'matrix-form', 'contact', true),
  ('00000000-0000-4000-f100-000000000002', 'Matrix hidden form', 'matrix-hidden-form', 'contact', false);
insert into public.crm_integrations (id, name, base_url)
values ('00000000-0000-4000-f000-000000000001', 'Matrix CRM', 'https://crm.example.test');
insert into public.crm_integration_secrets (integration_id, api_key)
values ('00000000-0000-4000-f000-000000000001', 'not-a-real-key');
insert into public.form_submissions (id, form_name) values ('00000000-0000-4000-d100-000000000001', 'Matrix form');
insert into public.crm_api_logs (id, integration_name, outcome) values ('00000000-0000-4000-d200-000000000001', 'Matrix CRM', 'success');
insert into public.site_settings (key, value) values ('matrix_probe', '{"matrix": 1}');
insert into public.content_categories (module, slug, name, active) values
  ('blog', 'matrix-active', 'Matrix active', true),
  ('blog', 'matrix-hidden', 'Matrix hidden', false),
  ('faq', 'matrix-faq', 'Matrix questions', true),
  ('department', 'matrix-dept', 'Matrix department', true);
insert into public.faqs (category_id, question, answer, status)
select id, 'Matrix published question', 'Matrix published answer', 'published'
  from public.content_categories where module = 'faq' and slug = 'matrix-faq'
union all
select id, 'Matrix draft question', 'Matrix draft answer', 'draft'
  from public.content_categories where module = 'faq' and slug = 'matrix-faq';
insert into public.blog_posts (id, slug, title, excerpt, body, author_name, status, deleted_at) values
  ('00000000-0000-4000-c400-000000000001', 'matrix-published', 'Matrix published', 'A summary.', '[{"type": "paragraph", "text": "Body."}]', 'Matrix Author', 'published', null),
  ('00000000-0000-4000-c400-000000000002', 'matrix-draft', 'Matrix draft', '', '[]', 'Matrix Author', 'draft', null),
  ('00000000-0000-4000-c400-000000000003', 'matrix-trashed', 'Matrix trashed', '', '[]', 'Matrix Author', 'draft', now());
insert into public.job_postings (
  id, slug, title, department_id, location, work_mode, employment_type, summary, description, requirements,
  apply_url, status, closes_at, posted_at, deleted_at
)
select vals.id::uuid, vals.slug, vals.title, category.id, 'Chennai', 'onsite', 'full_time', 'A summary.', 'A description.',
  'A requirement.', 'https://jobs.example.test/apply', vals.status, vals.closes_at::timestamptz,
  case when vals.status = 'open' then now() end, vals.deleted_at::timestamptz
from public.content_categories as category
cross join (values
  ('00000000-0000-4000-c600-000000000001', 'matrix-open-job', 'Matrix open job', 'open', null, null),
  ('00000000-0000-4000-c600-000000000002', 'matrix-draft-job', 'Matrix draft job', 'draft', null, null),
  ('00000000-0000-4000-c600-000000000003', 'matrix-expired-job', 'Matrix expired job', 'open', '2020-01-01 00:00:00+00', null),
  ('00000000-0000-4000-c600-000000000004', 'matrix-trashed-job', 'Matrix trashed job', 'closed', null, '2026-01-01 00:00:00+00')
) as vals (id, slug, title, status, closes_at, deleted_at)
where category.module = 'department' and category.slug = 'matrix-dept';
insert into public.app_config (key, value) values ('matrix.probe', 'x');
insert into public.internal_cron_tokens (name, token) values ('matrix_probe', repeat('x', 40));
insert into public.idempotency_keys (scope, subject, key) values ('matrix_probe', 'x', gen_random_uuid());
insert into public.public_rate_limits (scope, subject_hash, window_start, hits) values ('matrix_probe', 'aaaaaaaaaaaaaaaa', now(), 1);
insert into public.ai_usage_events (request_id, occurred_at, caller, prompt_version, outcome) values ('matrix_probe', now(), 'anonymous', 'matrix', 'answered');
insert into public.ai_chat_leads (kind, proposal_id) values ('enquiry', 'matrix_probe');
insert into public.interest_actions (user_id, project_id, action, points, source) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-c000-000000000001', 'details', 1, 'chat');
insert into public.interest_states (user_id, project_id, not_now_count) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-c000-000000000001', 1);
insert into public.interest_shares (user_id, project_id, builder_id, referral_kind) values
  ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-c000-000000000001', '00000000-0000-4000-b000-000000000001', 'interest');
insert into public.lead_inbox (source, project_id, name, phone, campaign) values
  ('meta_ad', '00000000-0000-4000-c000-000000000001', 'Matrix Inbox', '919100000009', 'matrix_probe');
insert into public.ad_lead_forms (platform, form_id, project_id, label) values
  ('google', 'matrix_probe', '00000000-0000-4000-c000-000000000001', 'Matrix form link');
insert into public.ai_web_answers (query_key, query, answer, expires_at) values ('matrix probe', 'matrix probe', 'Matrix answer', now() + interval '7 days');
insert into public.places_usage_daily (day, api, caller, outcome, calls) values (current_date, 'matrix_probe', 'search_box', 'ok', 1);
insert into public.sponsor_stats (day, slot, sponsor_key, views, clicks) values (current_date, 'hero', 'matrix_probe', 1, 0);
insert into public.sponsor_seen (day, slot, sponsor_key, kind, visitor_hash) values (current_date, 'hero', 'matrix_probe', 'view', repeat('a', 40));
insert into public.cities (key, name) values ('matrixprobe', 'Matrix Probe');
insert into public.builder_feedback (builder_id, message) values ('00000000-0000-4000-b000-000000000001', 'matrix probe');
insert into public.builder_ai_problem_reports (user_id, chat_id, messages) values
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-9000-0000000000f1', '[{"role":"builder","text":"matrix probe"}]');
insert into public.builder_ai_blocks (builder_id) values ('00000000-0000-4000-b000-000000000001');
insert into public.builder_research_links (builder_id, position, url, topic) values
  ('00000000-0000-4000-b000-000000000001', 1, 'https://matrix-a.example/about', 'about_company'),
  ('00000000-0000-4000-b000-000000000002', 1, 'https://matrix-b.example/about', 'about_company');
insert into public.builder_research_reads (builder_id, url, kind, ok) values
  ('00000000-0000-4000-b000-000000000001', 'https://matrix-a.example/read', 'read', true),
  ('00000000-0000-4000-b000-000000000002', 'https://matrix-b.example/read', 'read', true);
insert into public.builder_research_pages (builder_id, page_key, url) values
  ('00000000-0000-4000-b000-000000000001', 'matrix-a.example/copy', 'https://matrix-a.example/copy'),
  ('00000000-0000-4000-b000-000000000002', 'matrix-b.example/copy', 'https://matrix-b.example/copy');

-- Layer 1: the privileges each role holds on each table (S select, I insert, U update, D delete, T truncate; select,
-- insert and update count when held on any column, as the column grants are).
create temp table exp_grants (t text primary key, anon text, authed text, service text);
insert into exp_grants values
  ('ai_assistant_settings', '', 'S,U', 'S,I,U,D,T'),
  ('ai_chat_leads', '', '', 'S,I,U,D,T'),
  ('ai_usage_events', '', '', 'S,I,U,D,T'),
  ('ai_web_answers', '', '', 'S,I,U,D,T'),
  ('app_config', '', '', 'S,I,U,D,T'),
  ('audit_log', '', 'S', 'S'),
  ('blog_posts', 'S', 'S,I,U', 'S,I,U,D,T'),
  ('builder_feedback', '', '', 'S,I,U,D,T'),
  ('builder_ai_problem_reports', '', '', 'S,I,U,D,T'),
  ('builder_ai_blocks', '', '', 'S,I,U,D,T'),
  ('builder_research_links', '', 'S', 'S,I,U,D,T'),
  ('builder_research_reads', '', 'S', 'S,I,U,D,T'),
  ('builder_research_pages', '', 'S,D', 'S,I,U,D,T'),
  ('builders', 'S', 'S,U', 'S,I,U,D,T'),
  ('cities', 'S', 'S', 'S,I,U,D,T'),
  ('content_categories', 'S', 'S,I,U,D', 'S,I,U,D,T'),
  ('crm_api_logs', '', 'S', 'S,I,U,D,T'),
  ('crm_integration_secrets', '', '', 'S,I,U,D,T'),
  ('crm_integrations', '', 'S,I,U,D', 'S,I,U,D,T'),
  ('customer_search_needs', '', 'S,D', 'S,I,U,D,T'),
  ('enquiries', '', 'S,U', 'S,I,U,D,T'),
  ('faqs', 'S', 'S,I,U', 'S,I,U,D,T'),
  ('job_postings', 'S', 'S,I,U', 'S,I,U,D,T'),
  ('form_submissions', '', 'S', 'S,I,U,D,T'),
  ('forms', 'S', 'S,I,U,D', 'S,I,U,D,T'),
  ('idempotency_keys', '', '', 'S,I,U,D,T'),
  ('interest_actions', '', '', 'S,I,U,D,T'),
  ('interest_shares', '', '', 'S,I,U,D,T'),
  ('interest_states', '', '', 'S,I,U,D,T'),
  ('lead_inbox', '', 'S', 'S,I,U,D,T'),
  ('ad_lead_forms', '', 'S,I,U,D', 'S,I,U,D,T'),
  ('internal_cron_tokens', '', '', 'S,I,U,D,T'),
  ('listing_media', '', 'S,U,D', 'S,I,U,D,T'),
  ('places_usage_daily', '', '', 'S,I,U,D,T'),
  ('profiles', '', 'S,U', 'S,I,U,D,T'),
  ('project_events', '', 'S', 'S,I,U,D,T'),
  ('project_leads', '', 'S,U', 'S,I,U,D,T'),
  ('project_price_trends', '', 'S,I,U,D', 'S,I,U,D,T'),
  ('project_units', '', 'S,I,U,D', 'S,I,U,D,T'),
  ('projects', '', 'S,I,U,D', 'S,I,U,D,T'),
  ('properties', '', 'S,I,U,D', 'S,I,U,D,T'),
  ('public_rate_limits', '', '', 'S,I,U,D,T'),
  ('saved_projects', '', 'S,I,D', 'S,I,U,D,T'),
  ('saved_properties', '', 'S,I,D', 'S,I,U,D,T'),
  ('site_settings', 'S', 'S,I,U', 'S,I,U,D,T'),
  ('sponsor_seen', '', '', 'S,I,U,D,T'),
  ('sponsor_stats', '', '', 'S,I,U,D,T'),
  ('user_roles', '', 'S,I,U,D', 'S,I,U,D,T');

create function pg_temp.privileges(who text, tbl text) returns text
language sql
as $$
  select concat_ws(',',
    case when has_any_column_privilege(who, c.oid, 'SELECT') then 'S' end,
    case when has_any_column_privilege(who, c.oid, 'INSERT') then 'I' end,
    case when has_any_column_privilege(who, c.oid, 'UPDATE') then 'U' end,
    case when has_table_privilege(who, c.oid, 'DELETE') then 'D' end,
    case when has_table_privilege(who, c.oid, 'TRUNCATE') then 'T' end)
  from pg_class as c
  where c.oid = ('public.' || tbl)::regclass
$$;

-- Layer 2: what each person can see. A probe is a fixture found by its own id; the expected list for a table is the
-- probes each of the seven people can see, in the order anon, A, B, builder A, builder B, builder C, admin.
create temp table probe (t text not null, label text not null, pred text not null);
insert into probe values
  ('properties', 'p1', 'id = ''{p1}'''), ('properties', 'p2', 'id = ''{p2}'''),
  ('properties', 'p3', 'id = ''{p3}'''), ('properties', 'p4', 'id = ''{p4}'''),
  ('listing_media', 'm1', 'id = ''{m1}'''), ('listing_media', 'm2', 'id = ''{m2}'''),
  ('enquiries', 'e1', 'id = ''{e1}'''), ('enquiries', 'e2', 'id = ''{e2}'''), ('enquiries', 'e3', 'id = ''{e3}'''),
  ('saved_properties', 's1', 'user_id = ''{uC1}'' and property_id = ''{p3}'''),
  ('saved_properties', 's2', 'user_id = ''{uC2}'' and property_id = ''{p1}'''),
  ('profiles', 'u1', 'id = ''{uC1}'''), ('profiles', 'u2', 'id = ''{uC2}'''), ('profiles', 'u3', 'id = ''{uB1}'''),
  ('user_roles', 'r1', 'user_id = ''{uC1}'' and role = ''customer'''),
  ('user_roles', 'r2', 'user_id = ''{uC2}'' and role = ''customer'''),
  ('user_roles', 'r3', 'user_id = ''{uB1}'' and role = ''builder'''),
  ('builders', 'g1', 'id = ''{BA}'''), ('builders', 'g2', 'id = ''{BB}'''), ('builders', 'g3', 'id = ''{BC}'''),
  ('projects', 'pr1', 'id = ''{pr1}'''), ('projects', 'pr2', 'id = ''{pr2}'''), ('projects', 'pr3', 'id = ''{pr3}'''),
  ('projects', 'pr4', 'id = ''{pr4}'''), ('projects', 'pr5', 'id = ''{pr5}'''),
  ('saved_projects', 's1', 'user_id = ''{uC1}'' and project_id = ''{pr3}'''),
  ('saved_projects', 's2', 'user_id = ''{uC2}'' and project_id = ''{pr1}'''),
  ('customer_search_needs', 'n1', 'user_id = ''{uC1}'''),
  ('project_units', 'u1', 'id = ''{u1}'''), ('project_units', 'u2', 'id = ''{u2}'''), ('project_units', 'u3', 'id = ''{u3}'''),
  ('project_price_trends', 't1', 'id = ''{t1}'''), ('project_price_trends', 't2', 'id = ''{t2}'''),
  ('project_leads', 'l1', 'id = ''{l1}'''), ('project_leads', 'l3', 'id = ''{l3}'''),
  ('project_events', 'v1', 'project_id = ''{pr1}'''), ('project_events', 'v3', 'project_id = ''{pr3}'''),
  ('forms', 'f1', 'id = ''{f1}'''), ('forms', 'f2', 'id = ''{f2}'''),
  ('site_settings', 'k1', 'key = ''matrix_probe'''),
  ('content_categories', 'c1', 'slug = ''matrix-active'''), ('content_categories', 'c2', 'slug = ''matrix-hidden'''),
  ('blog_posts', 'b1', 'id = ''{bp1}'''), ('blog_posts', 'b2', 'id = ''{bp2}'''), ('blog_posts', 'b3', 'id = ''{bp3}'''),
  ('faqs', 'q1', 'question = ''Matrix published question'''), ('faqs', 'q2', 'question = ''Matrix draft question'''),
  ('job_postings', 'j1', 'id = ''{jp1}'''), ('job_postings', 'j2', 'id = ''{jp2}'''),
  ('job_postings', 'j3', 'id = ''{jp3}'''), ('job_postings', 'j4', 'id = ''{jp4}'''),
  ('form_submissions', 'x1', 'id = ''{fs1}'''), ('crm_api_logs', 'x1', 'id = ''{cl1}'''),
  ('crm_integrations', 'x1', 'id = ''{ci1}'''), ('crm_integration_secrets', 'x1', 'integration_id = ''{ci1}'''),
  ('audit_log', 'x1', 'action = ''builder.created'''),
  ('app_config', 'x1', 'key = ''matrix.probe'''), ('internal_cron_tokens', 'x1', 'name = ''matrix_probe'''),
  ('idempotency_keys', 'x1', 'scope = ''matrix_probe'''), ('public_rate_limits', 'x1', 'scope = ''matrix_probe'''),
  ('ai_usage_events', 'x1', 'request_id = ''matrix_probe'''),
  ('ai_chat_leads', 'x1', 'proposal_id = ''matrix_probe'''),
  ('interest_actions', 'x1', 'user_id = ''{uC1}'' and project_id = ''{pr1}'''),
  ('interest_states', 'x1', 'user_id = ''{uC1}'' and project_id = ''{pr1}'''),
  ('interest_shares', 'x1', 'user_id = ''{uC1}'' and project_id = ''{pr1}'''),
  ('lead_inbox', 'x1', 'campaign = ''matrix_probe'''),
  ('ad_lead_forms', 'x1', 'form_id = ''matrix_probe'''),
  ('ai_assistant_settings', 'x1', 'id = 1'),
  ('ai_web_answers', 'x1', 'query_key = ''matrix probe'''),
  ('places_usage_daily', 'x1', 'api = ''matrix_probe'''),
  ('sponsor_stats', 'x1', 'sponsor_key = ''matrix_probe'''),
  ('sponsor_seen', 'x1', 'sponsor_key = ''matrix_probe'''),
  ('builder_feedback', 'x1', 'message = ''matrix probe'''),
  ('builder_ai_problem_reports', 'x1', 'chat_id = ''00000000-0000-4000-9000-0000000000f1'''),
  ('builder_ai_blocks', 'x1', 'builder_id = ''{BA}'''),
  ('builder_research_links', 'k1', 'url = ''https://matrix-a.example/about'''),
  ('builder_research_links', 'k2', 'url = ''https://matrix-b.example/about'''),
  ('builder_research_reads', 'k1', 'url = ''https://matrix-a.example/read'''),
  ('builder_research_reads', 'k2', 'url = ''https://matrix-b.example/read'''),
  ('builder_research_pages', 'k1', 'url = ''https://matrix-a.example/copy'''),
  ('builder_research_pages', 'k2', 'url = ''https://matrix-b.example/copy'''),
  ('cities', 'x1', 'key = ''matrixprobe''');

create function pg_temp.sees(who text, tbl text) returns text
language plpgsql
as $$
declare
  labels text[];
  preds text[];
  seen boolean;
  found_labels text[] := '{}';
begin
  select array_agg(label order by label), array_agg(pg_temp.fill(pred) order by label)
  into labels, preds from pg_temp.probe where t = tbl;
  perform pg_temp.become(who);
  for i in 1..coalesce(array_length(labels, 1), 0) loop
    begin
      execute format('select exists (select 1 from public.%I where %s)', tbl, preds[i]) into seen;
    exception when insufficient_privilege then
      seen := false;
    end;
    if seen then found_labels := found_labels || labels[i]; end if;
  end loop;
  perform pg_temp.become('postgres');
  return array_to_string(found_labels, ',');
end;
$$;

create temp table exp_vis (t text not null, who text not null, seen text not null);
insert into exp_vis
select x.t, r.who, x.by_who[r.n]
from (values
  ('properties', array['', 'p1,p2,p3', 'p1,p3,p4', 'p1,p3', 'p1,p3', 'p1,p3', 'p1,p2,p3,p4']),
  ('listing_media', array['', 'm1,m2', 'm1', 'm1', 'm1', 'm1', 'm1,m2']),
  ('enquiries', array['', 'e1,e2', 'e1,e2,e3', 'e3', '', '', 'e1,e2,e3']),
  ('saved_properties', array['', 's1', 's2', '', '', '', 's1,s2']),
  ('saved_projects', array['', 's1', 's2', '', '', '', 's1,s2']),
  ('customer_search_needs', array['', 'n1', '', '', '', '', '']),
  ('profiles', array['', 'u1', 'u2', 'u3', '', '', 'u1,u2,u3']),
  ('user_roles', array['', 'r1', 'r2', 'r3', '', '', 'r1,r2,r3']),
  ('builders', array['g1,g2', 'g1,g2', 'g1,g2', 'g1,g2', 'g1,g2', 'g1,g2', 'g1,g2,g3']),
  ('projects', array['', 'pr1,pr3', 'pr1,pr3', 'pr1,pr2,pr3', 'pr1,pr3,pr5', 'pr1,pr3', 'pr1,pr2,pr3,pr4,pr5']),
  ('project_units', array['', 'u1,u3', 'u1,u3', 'u1,u2,u3', 'u1,u3', 'u1,u3', 'u1,u2,u3']),
  ('project_price_trends', array['', 't1', 't1', 't1,t2', 't1', 't1', 't1,t2']),
  ('project_leads', array['', '', '', 'l1', 'l3', '', 'l1,l3']),
  ('project_events', array['', '', '', 'v1', 'v3', '', 'v1,v3']),
  ('forms', array['f1', 'f1', 'f1', 'f1', 'f1', 'f1', 'f1,f2']),
  ('site_settings', array['k1', 'k1', 'k1', 'k1', 'k1', 'k1', 'k1']),
  ('content_categories', array['c1', 'c1', 'c1', 'c1', 'c1', 'c1', 'c1,c2']),
  ('blog_posts', array['b1', 'b1', 'b1', 'b1', 'b1', 'b1', 'b1,b2,b3']),
  ('faqs', array['q1', 'q1', 'q1', 'q1', 'q1', 'q1', 'q1,q2']),
  ('job_postings', array['j1', 'j1', 'j1', 'j1', 'j1', 'j1', 'j1,j2,j3,j4']),
  ('form_submissions', array['', '', '', '', '', '', 'x1']),
  ('crm_api_logs', array['', '', '', '', '', '', 'x1']),
  ('crm_integrations', array['', '', '', '', '', '', 'x1']),
  ('audit_log', array['', '', '', '', '', '', 'x1']),
  ('crm_integration_secrets', array['', '', '', '', '', '', '']),
  ('app_config', array['', '', '', '', '', '', '']),
  ('internal_cron_tokens', array['', '', '', '', '', '', '']),
  ('idempotency_keys', array['', '', '', '', '', '', '']),
  ('public_rate_limits', array['', '', '', '', '', '', '']),
  ('ai_usage_events', array['', '', '', '', '', '', '']),
  ('ai_chat_leads', array['', '', '', '', '', '', '']),
  ('interest_actions', array['', '', '', '', '', '', '']),
  ('interest_states', array['', '', '', '', '', '', '']),
  ('interest_shares', array['', '', '', '', '', '', '']),
  ('lead_inbox', array['', '', '', '', '', '', 'x1']),
  ('ad_lead_forms', array['', '', '', '', '', '', 'x1']),
  ('ai_assistant_settings', array['', '', '', '', '', '', 'x1']),
  ('ai_web_answers', array['', '', '', '', '', '', '']),
  ('places_usage_daily', array['', '', '', '', '', '', '']),
  ('sponsor_stats', array['', '', '', '', '', '', '']),
  ('sponsor_seen', array['', '', '', '', '', '', '']),
  ('builder_feedback', array['', '', '', '', '', '', '']),
  ('builder_ai_problem_reports', array['', '', '', '', '', '', '']),
  ('builder_ai_blocks', array['', '', '', '', '', '', '']),
  ('builder_research_links', array['', '', '', 'k1', 'k2', '', 'k1,k2']),
  ('builder_research_reads', array['', '', '', 'k1', 'k2', '', 'k1,k2']),
  ('builder_research_pages', array['', '', '', 'k1', 'k2', '', 'k1,k2']),
  ('cities', array['x1', 'x1', 'x1', 'x1', 'x1', 'x1', 'x1'])
) as x(t, by_who)
cross join unnest(array['anon', 'ca', 'cb', 'ba', 'bb', 'bc', 'ad']) with ordinality as r(who, n);

-- Layer 3: what each person can write. The statement is run as that person and always undone; "yes" is a change to at
-- least one row, "no" is an error or no row changed (what the policy hid). The result is also in the test's name.
create function pg_temp.try(who text, stmt text) returns text
language plpgsql
as $$
declare
  changed bigint;
  code text;
  detail text;
begin
  -- The names are replaced first: the alias table is the test's own, and the person tried could not read it.
  stmt := pg_temp.fill(stmt);
  perform pg_temp.become(who);
  begin
    execute stmt;
    get diagnostics changed = row_count;
    raise exception 'undo' using errcode = 'P0001', detail = changed::text;
  exception when others then
    get stacked diagnostics code = returned_sqlstate, detail = pg_exception_detail;
    perform pg_temp.become('postgres');
    if code = 'P0001' and detail ~ '^[0-9]+$' then
      return case when detail::bigint > 0 then 'yes' else 'no:0 rows' end;
    end if;
    return 'no:' || code;
  end;
end;
$$;

create temp table exp_write (n serial, label text not null, who text not null, stmt text not null, expected text not null);
insert into exp_write (label, who, stmt, expected) values
  -- properties: only the owner changes or deletes a listing; the admin goes through moderation, not a direct edit
  ('properties: the owner edits their draft', 'ca', $q$update public.properties set title = 'Matrix edit' where id = '{p2}'$q$, 'yes'),
  ('properties: another customer edits it', 'cb', $q$update public.properties set title = 'Matrix edit' where id = '{p2}'$q$, 'no'),
  ('properties: a visitor edits it', 'anon', $q$update public.properties set title = 'Matrix edit' where id = '{p2}'$q$, 'no'),
  ('properties: the admin does not edit it directly', 'ad', $q$update public.properties set title = 'Matrix edit' where id = '{p2}'$q$, 'no'),
  ('properties: the owner deletes their draft', 'ca', $q$delete from public.properties where id = '{p2}'$q$, 'yes'),
  ('properties: another customer deletes it', 'cb', $q$delete from public.properties where id = '{p2}'$q$, 'no'),
  ('properties: a customer with a verified phone starts a draft', 'ca', $q$insert into public.properties (title) values ('Matrix draft')$q$, 'yes'),
  ('properties: a builder without a verified phone cannot', 'ba', $q$insert into public.properties (title) values ('Matrix draft')$q$, 'no'),
  ('properties: a visitor cannot start one', 'anon', $q$insert into public.properties (title) values ('Matrix draft')$q$, 'no'),
  ('properties: a customer cannot name the owner', 'ca', $q$insert into public.properties (owner_id, title) values ('{uC2}', 'Matrix draft')$q$, 'no'),
  -- listing_media: the owner edits and deletes their listing's photos; the admin may delete; nobody inserts from a client
  ('listing_media: the owner edits a photo of their listing', 'ca', $q$update public.listing_media set alt_text = 'Matrix' where id = '{m1}'$q$, 'yes'),
  ('listing_media: another customer edits it', 'cb', $q$update public.listing_media set alt_text = 'Matrix' where id = '{m1}'$q$, 'no'),
  ('listing_media: a visitor edits it', 'anon', $q$update public.listing_media set alt_text = 'Matrix' where id = '{m1}'$q$, 'no'),
  ('listing_media: the admin does not edit it', 'ad', $q$update public.listing_media set alt_text = 'Matrix' where id = '{m1}'$q$, 'no'),
  ('listing_media: the owner deletes a photo of their draft', 'ca', $q$delete from public.listing_media where id = '{m2}'$q$, 'yes'),
  ('listing_media: another customer deletes it', 'cb', $q$delete from public.listing_media where id = '{m2}'$q$, 'no'),
  ('listing_media: the admin deletes a photo', 'ad', $q$delete from public.listing_media where id = '{m1}'$q$, 'yes'),
  ('listing_media: nobody adds a photo from a client', 'ca', $q$insert into public.listing_media (listing_id, storage_path, mime, bytes, width, height) values ('{p2}', 'matrix/new.webp', 'image/webp', 1000, 1600, 1200)$q$, 'no'),
  -- enquiries: only the listing's owner moves one on; the sender, others and the admin do not; nobody inserts from a client
  ('enquiries: the listing owner moves an enquiry on', 'ca', $q$update public.enquiries set status = 'contacted' where id = '{e1}'$q$, 'yes'),
  ('enquiries: the sender cannot', 'cb', $q$update public.enquiries set status = 'contacted' where id = '{e1}'$q$, 'no'),
  ('enquiries: another signed-in person cannot', 'ba', $q$update public.enquiries set status = 'contacted' where id = '{e1}'$q$, 'no'),
  ('enquiries: the admin cannot', 'ad', $q$update public.enquiries set status = 'contacted' where id = '{e1}'$q$, 'no'),
  ('enquiries: a visitor cannot', 'anon', $q$update public.enquiries set status = 'contacted' where id = '{e1}'$q$, 'no'),
  ('enquiries: nobody sends one from a client', 'ca', $q$insert into public.enquiries (property_id, name, phone) values ('{p1}', 'Matrix', '9841000099')$q$, 'no'),
  -- saved_properties: a person keeps their own saves; a save needs a verified phone and a live listing
  ('saved_properties: a customer removes their own save', 'ca', $q$delete from public.saved_properties where property_id = '{p3}' and user_id = '{uC1}'$q$, 'yes'),
  ('saved_properties: another customer removes it', 'cb', $q$delete from public.saved_properties where property_id = '{p3}' and user_id = '{uC1}'$q$, 'no'),
  ('saved_properties: a visitor removes it', 'anon', $q$delete from public.saved_properties where property_id = '{p3}' and user_id = '{uC1}'$q$, 'no'),
  ('saved_properties: a customer saves a live listing', 'ca', $q$insert into public.saved_properties (property_id) values ('{p1}')$q$, 'yes'),
  ('saved_properties: without a verified phone, no', 'ba', $q$insert into public.saved_properties (property_id) values ('{p1}')$q$, 'no'),
  ('saved_properties: a listing that is not live, no', 'ca', $q$insert into public.saved_properties (property_id) values ('{p2}')$q$, 'no'),
  -- saved_projects: the same rules as saved homes (ADR-227)
  -- customer_search_needs (ADR-249): the customer alone reads and deletes their row; changes go through the functions
  ('customer_search_needs: a customer cannot change their row directly', 'ca', $q$update public.customer_search_needs set city = 'Madurai' where user_id = '{uC1}'$q$, 'no'),
  ('customer_search_needs: a customer cannot turn the match emails on directly (ADR-250)', 'ca', $q$update public.customer_search_needs set email_matches = true where user_id = '{uC1}'$q$, 'no'),
  ('customer_search_needs: a customer cannot mark the no-email line as shown directly (ADR-250)', 'ca', $q$update public.customer_search_needs set match_emails_no_email_shown_at = now() where user_id = '{uC1}'$q$, 'no'),
  ('customer_search_needs: a customer cannot write a row directly', 'cb', $q$insert into public.customer_search_needs (user_id) values ('{uC2}')$q$, 'no'),
  ('customer_search_needs: another customer cannot delete it', 'cb', $q$delete from public.customer_search_needs where user_id = '{uC1}'$q$, 'no'),
  ('customer_search_needs: the admin cannot delete it', 'ad', $q$delete from public.customer_search_needs where user_id = '{uC1}'$q$, 'no'),
  ('customer_search_needs: a visitor cannot delete it', 'anon', $q$delete from public.customer_search_needs where user_id = '{uC1}'$q$, 'no'),
  ('customer_search_needs: a customer deletes their own row', 'ca', $q$delete from public.customer_search_needs where user_id = '{uC1}'$q$, 'yes'),
  ('saved_projects: a customer removes their own save', 'ca', $q$delete from public.saved_projects where project_id = '{pr3}' and user_id = '{uC1}'$q$, 'yes'),
  ('saved_projects: another customer removes it', 'cb', $q$delete from public.saved_projects where project_id = '{pr3}' and user_id = '{uC1}'$q$, 'no'),
  ('saved_projects: a visitor removes it', 'anon', $q$delete from public.saved_projects where project_id = '{pr3}' and user_id = '{uC1}'$q$, 'no'),
  ('saved_projects: a customer saves a live project', 'ca', $q$insert into public.saved_projects (project_id) values ('{pr1}')$q$, 'yes'),
  ('saved_projects: without a verified phone, no', 'ba', $q$insert into public.saved_projects (project_id) values ('{pr1}')$q$, 'no'),
  ('saved_projects: a project that is not live, no', 'ca', $q$insert into public.saved_projects (project_id) values ('{pr2}')$q$, 'no'),
  -- profiles: a person changes their own name only
  ('profiles: a customer changes their own name', 'ca', $q$update public.profiles set full_name = 'Matrix' where id = '{uC1}'$q$, 'yes'),
  ('profiles: another customer cannot', 'cb', $q$update public.profiles set full_name = 'Matrix' where id = '{uC1}'$q$, 'no'),
  ('profiles: a visitor cannot', 'anon', $q$update public.profiles set full_name = 'Matrix' where id = '{uC1}'$q$, 'no'),
  ('profiles: the admin cannot', 'ad', $q$update public.profiles set full_name = 'Matrix' where id = '{uC1}'$q$, 'no'),
  -- user_roles: only the admin grants a role, and never super_admin
  ('user_roles: the admin grants a role', 'ad', $q$insert into public.user_roles (user_id, role) values ('{uC1}', 'agent')$q$, 'yes'),
  ('user_roles: nobody grants super_admin', 'ad', $q$insert into public.user_roles (user_id, role) values ('{uC1}', 'super_admin')$q$, 'no'),
  ('user_roles: a customer cannot grant themselves a role', 'ca', $q$insert into public.user_roles (user_id, role) values ('{uC1}', 'agent')$q$, 'no'),
  ('user_roles: a customer cannot remove another person''s role', 'ca', $q$delete from public.user_roles where user_id = '{uC2}'$q$, 'no'),
  ('user_roles: a builder cannot remove their own role', 'ba', $q$delete from public.user_roles where user_id = '{uB1}' and role = 'builder'$q$, 'no'),
  -- site_settings: public to read, the admin alone writes
  ('site_settings: the admin changes a setting', 'ad', $q$update public.site_settings set value = '{"matrix": 2}' where key = 'matrix_probe'$q$, 'yes'),
  ('site_settings: a customer cannot', 'ca', $q$update public.site_settings set value = '{"matrix": 2}' where key = 'matrix_probe'$q$, 'no'),
  ('site_settings: a builder cannot', 'ba', $q$update public.site_settings set value = '{"matrix": 2}' where key = 'matrix_probe'$q$, 'no'),
  ('site_settings: a visitor cannot', 'anon', $q$update public.site_settings set value = '{"matrix": 2}' where key = 'matrix_probe'$q$, 'no'),
  ('site_settings: the admin adds a setting', 'ad', $q$insert into public.site_settings (key, value) values ('matrix_new', '{}')$q$, 'yes'),
  ('site_settings: a builder cannot add one', 'ba', $q$insert into public.site_settings (key, value) values ('matrix_new', '{}')$q$, 'no'),
  -- ai_assistant_settings (ADR-218): the admin alone reads and changes the credit bought
  ('ai_assistant_settings: the admin changes the credit bought', 'ad', $q$update public.ai_assistant_settings set credit_bought_usd = 30 where id = 1$q$, 'yes'),
  ('ai_assistant_settings: a customer cannot', 'ca', $q$update public.ai_assistant_settings set credit_bought_usd = 30 where id = 1$q$, 'no'),
  ('ai_assistant_settings: a builder cannot', 'ba', $q$update public.ai_assistant_settings set credit_bought_usd = 30 where id = 1$q$, 'no'),
  ('ai_assistant_settings: a visitor cannot', 'anon', $q$update public.ai_assistant_settings set credit_bought_usd = 30 where id = 1$q$, 'no'),
  -- ai_web_answers (ADR-218): only the server keeps the web search memory
  ('ai_web_answers: the admin cannot plant an answer', 'ad', $q$insert into public.ai_web_answers (query_key, query, answer, expires_at) values ('planted', 'planted', 'x', now() + interval '1 day')$q$, 'no'),
  ('ai_web_answers: a customer cannot change one', 'ca', $q$update public.ai_web_answers set answer = 'x' where query_key = 'matrix probe'$q$, 'no'),
  -- content_categories: public to read while active, the admin alone writes
  ('content_categories: the admin edits a category', 'ad', $q$update public.content_categories set name = 'Matrix two' where slug = 'matrix-active'$q$, 'yes'),
  ('content_categories: a customer cannot', 'ca', $q$update public.content_categories set name = 'Matrix two' where slug = 'matrix-active'$q$, 'no'),
  ('content_categories: a builder cannot', 'ba', $q$update public.content_categories set name = 'Matrix two' where slug = 'matrix-active'$q$, 'no'),
  ('content_categories: a visitor cannot', 'anon', $q$update public.content_categories set name = 'Matrix two' where slug = 'matrix-active'$q$, 'no'),
  ('content_categories: the admin adds a category', 'ad', $q$insert into public.content_categories (module, slug, name) values ('faq', 'matrix-new', 'Matrix new')$q$, 'yes'),
  ('content_categories: a builder cannot add one', 'ba', $q$insert into public.content_categories (module, slug, name) values ('faq', 'matrix-new', 'Matrix new')$q$, 'no'),
  ('content_categories: the admin deletes a category', 'ad', $q$delete from public.content_categories where slug = 'matrix-hidden'$q$, 'yes'),
  ('content_categories: a customer cannot delete one', 'ca', $q$delete from public.content_categories where slug = 'matrix-hidden'$q$, 'no'),
  -- blog_posts: public to read while published, the admin alone writes, and nobody deletes (Trash is an update)
  ('blog_posts: the admin edits an article', 'ad', $q$update public.blog_posts set title = 'Matrix two' where id = '{bp1}'$q$, 'yes'),
  ('blog_posts: a customer cannot', 'ca', $q$update public.blog_posts set title = 'Matrix two' where id = '{bp1}'$q$, 'no'),
  ('blog_posts: a builder cannot', 'ba', $q$update public.blog_posts set title = 'Matrix two' where id = '{bp1}'$q$, 'no'),
  ('blog_posts: a visitor cannot', 'anon', $q$update public.blog_posts set title = 'Matrix two' where id = '{bp1}'$q$, 'no'),
  ('blog_posts: the admin moves an article to Trash', 'ad', $q$update public.blog_posts set deleted_at = now() where id = '{bp2}'$q$, 'yes'),
  ('blog_posts: a customer cannot move one to Trash', 'ca', $q$update public.blog_posts set deleted_at = now() where id = '{bp2}'$q$, 'no'),
  ('blog_posts: the admin adds an article', 'ad', $q$insert into public.blog_posts (slug, title, author_name) values ('matrix-new', 'Matrix new', 'Matrix Author')$q$, 'yes'),
  ('blog_posts: a customer cannot add one', 'ca', $q$insert into public.blog_posts (slug, title, author_name) values ('matrix-new', 'Matrix new', 'Matrix Author')$q$, 'no'),
  ('blog_posts: a builder cannot add one', 'ba', $q$insert into public.blog_posts (slug, title, author_name) values ('matrix-new', 'Matrix new', 'Matrix Author')$q$, 'no'),
  ('blog_posts: a visitor cannot add one', 'anon', $q$insert into public.blog_posts (slug, title, author_name) values ('matrix-new', 'Matrix new', 'Matrix Author')$q$, 'no'),
  ('blog_posts: not even the admin deletes one', 'ad', $q$delete from public.blog_posts where id = '{bp3}'$q$, 'no'),
  -- job_postings: public to read while open, not closed by date and not in Trash; the admin alone writes; nobody deletes
  ('job_postings: the admin edits a job', 'ad', $q$update public.job_postings set title = 'Matrix job two' where id = '{jp1}'$q$, 'yes'),
  ('job_postings: a customer cannot', 'ca', $q$update public.job_postings set title = 'Matrix job two' where id = '{jp1}'$q$, 'no'),
  ('job_postings: a builder cannot', 'ba', $q$update public.job_postings set title = 'Matrix job two' where id = '{jp1}'$q$, 'no'),
  ('job_postings: a visitor cannot', 'anon', $q$update public.job_postings set title = 'Matrix job two' where id = '{jp1}'$q$, 'no'),
  ('job_postings: the admin closes a job', 'ad', $q$update public.job_postings set status = 'closed' where id = '{jp1}'$q$, 'yes'),
  ('job_postings: a customer cannot close one', 'ca', $q$update public.job_postings set status = 'closed' where id = '{jp1}'$q$, 'no'),
  ('job_postings: the admin adds a job', 'ad', $q$insert into public.job_postings (slug, title, department_id, location, work_mode, employment_type, apply_email) select 'matrix-new-job', 'Matrix new job', id, 'Madurai', 'remote', 'contract', 'jobs@example.test' from public.content_categories where module = 'department' and slug = 'matrix-dept'$q$, 'yes'),
  ('job_postings: a customer cannot add one', 'ca', $q$insert into public.job_postings (slug, title, department_id, location, work_mode, employment_type, apply_email) select 'matrix-new-job', 'Matrix new job', id, 'Madurai', 'remote', 'contract', 'jobs@example.test' from public.content_categories where module = 'department' and slug = 'matrix-dept'$q$, 'no'),
  ('job_postings: a builder cannot add one', 'ba', $q$insert into public.job_postings (slug, title, department_id, location, work_mode, employment_type, apply_email) select 'matrix-new-job', 'Matrix new job', id, 'Madurai', 'remote', 'contract', 'jobs@example.test' from public.content_categories where module = 'department' and slug = 'matrix-dept'$q$, 'no'),
  ('job_postings: a visitor cannot add one', 'anon', $q$insert into public.job_postings (slug, title, department_id, location, work_mode, employment_type, apply_email) select 'matrix-new-job', 'Matrix new job', id, 'Madurai', 'remote', 'contract', 'jobs@example.test' from public.content_categories where module = 'department' and slug = 'matrix-dept'$q$, 'no'),
  ('job_postings: not even the admin deletes one', 'ad', $q$delete from public.job_postings where id = '{jp4}'$q$, 'no'),
  -- faqs: public to read while published, not in the trash and in an active category; the admin alone writes; nobody deletes
  ('faqs: the admin edits a question', 'ad', $q$update public.faqs set answer = 'Matrix answer two' where question = 'Matrix draft question'$q$, 'yes'),
  ('faqs: a customer cannot', 'ca', $q$update public.faqs set answer = 'Matrix answer two' where question = 'Matrix published question'$q$, 'no'),
  ('faqs: a builder cannot', 'ba', $q$update public.faqs set answer = 'Matrix answer two' where question = 'Matrix published question'$q$, 'no'),
  ('faqs: a visitor cannot', 'anon', $q$update public.faqs set answer = 'Matrix answer two' where question = 'Matrix published question'$q$, 'no'),
  ('faqs: the admin adds a question', 'ad', $q$insert into public.faqs (category_id, question, answer) select id, 'Matrix new question', 'Matrix new answer' from public.content_categories where module = 'faq' and slug = 'matrix-faq'$q$, 'yes'),
  ('faqs: a builder cannot add one', 'ba', $q$insert into public.faqs (category_id, question, answer) select id, 'Matrix new question', 'Matrix new answer' from public.content_categories where module = 'faq' and slug = 'matrix-faq'$q$, 'no'),
  ('faqs: a customer cannot add one', 'ca', $q$insert into public.faqs (category_id, question, answer) select id, 'Matrix new question', 'Matrix new answer' from public.content_categories where module = 'faq' and slug = 'matrix-faq'$q$, 'no'),
  ('faqs: not even the admin deletes one', 'ad', $q$delete from public.faqs where question = 'Matrix draft question'$q$, 'no'),
  -- builders: an active builder edits their own record; the admin edits any; no one else
  ('builders: an active builder edits their own record', 'ba', $q$update public.builders set name = 'Builder A Ltd' where id = '{BA}'$q$, 'yes'),
  ('builders: another builder cannot', 'bb', $q$update public.builders set name = 'Builder A Ltd' where id = '{BA}'$q$, 'no'),
  ('builders: an inactive builder cannot even edit their own', 'bc', $q$update public.builders set name = 'Builder C Ltd' where id = '{BC}'$q$, 'no'),
  ('builders: a customer cannot', 'ca', $q$update public.builders set name = 'Builder A Ltd' where id = '{BA}'$q$, 'no'),
  ('builders: a visitor cannot', 'anon', $q$update public.builders set name = 'Builder A Ltd' where id = '{BA}'$q$, 'no'),
  ('builders: the admin edits a builder', 'ad', $q$update public.builders set name = 'Builder A Ltd' where id = '{BA}'$q$, 'yes'),
  -- projects: a builder works on their own; the admin on all; delete is the admin's; an inactive builder does nothing
  ('projects: a builder edits their own project', 'ba', $q$update public.projects set name = 'Matrix Edit' where id = '{pr1}'$q$, 'yes'),
  ('projects: another builder cannot', 'bb', $q$update public.projects set name = 'Matrix Edit' where id = '{pr1}'$q$, 'no'),
  ('projects: an inactive builder cannot edit their own', 'bc', $q$update public.projects set name = 'Matrix Edit' where id = '{pr4}'$q$, 'no'),
  ('projects: a customer cannot', 'ca', $q$update public.projects set name = 'Matrix Edit' where id = '{pr1}'$q$, 'no'),
  ('projects: a visitor cannot', 'anon', $q$update public.projects set name = 'Matrix Edit' where id = '{pr1}'$q$, 'no'),
  ('projects: the admin edits a project', 'ad', $q$update public.projects set name = 'Matrix Edit' where id = '{pr1}'$q$, 'yes'),
  ('projects: a builder cannot delete their own', 'ba', $q$delete from public.projects where id = '{pr2}'$q$, 'no'),
  ('projects: the admin deletes a project', 'ad', $q$delete from public.projects where id = '{pr2}'$q$, 'yes'),
  ('projects: a builder adds a project of their own', 'ba', $q$insert into public.projects (slug, name, locality, project_type, property_type, project_status, price, price_type, rera_not_applicable_reason) values ('matrix-new', 'Matrix New', 'Matrix', 'residential', 'apartment', 'ready_to_move', 5000000, 'basic', 'Below the size that needs registration.')$q$, 'yes'),
  ('projects: an inactive builder cannot add one', 'bc', $q$insert into public.projects (slug, name, locality) values ('matrix-new', 'Matrix New', 'Matrix')$q$, 'no'),
  ('projects: a customer cannot add one', 'ca', $q$insert into public.projects (slug, name, locality) values ('matrix-new', 'Matrix New', 'Matrix')$q$, 'no'),
  ('projects: a builder cannot add one for another builder', 'bb', $q$insert into public.projects (slug, name, locality, builder_id) values ('matrix-new', 'Matrix New', 'Matrix', '{BA}')$q$, 'no'),
  -- project_units: a builder works on the units of their own projects only
  ('project_units: a builder edits a unit of their own project', 'ba', $q$update public.project_units set floor_number = 2 where id = '{u1}'$q$, 'yes'),
  ('project_units: another builder cannot', 'bb', $q$update public.project_units set floor_number = 2 where id = '{u1}'$q$, 'no'),
  ('project_units: an inactive builder cannot', 'bc', $q$update public.project_units set floor_number = 2 where id = '{u1}'$q$, 'no'),
  ('project_units: a customer cannot', 'ca', $q$update public.project_units set floor_number = 2 where id = '{u1}'$q$, 'no'),
  ('project_units: a visitor cannot', 'anon', $q$update public.project_units set floor_number = 2 where id = '{u1}'$q$, 'no'),
  ('project_units: a builder adds a unit to their own project', 'ba', $q$insert into public.project_units (project_id, unit_number) values ('{pr1}', 'Z-9')$q$, 'yes'),
  ('project_units: another builder cannot add one', 'bb', $q$insert into public.project_units (project_id, unit_number) values ('{pr1}', 'Z-9')$q$, 'no'),
  ('project_units: a builder deletes a unit of their own project', 'ba', $q$delete from public.project_units where id = '{u1}'$q$, 'yes'),
  ('project_units: a builder cannot delete another builder''s unit', 'ba', $q$delete from public.project_units where id = '{u3}'$q$, 'no'),
  -- project_price_trends: the admin alone writes (a builder saves through a function)
  ('project_price_trends: a builder cannot edit a trend directly', 'ba', $q$update public.project_price_trends set price_per_sqft = 9100 where id = '{t1}'$q$, 'no'),
  ('project_price_trends: the admin edits a trend', 'ad', $q$update public.project_price_trends set price_per_sqft = 9100 where id = '{t1}'$q$, 'yes'),
  ('project_price_trends: a builder cannot add one', 'ba', $q$insert into public.project_price_trends (project_id, month, price_per_sqft) values ('{pr1}', '2026-09-01', 9000)$q$, 'no'),
  ('project_price_trends: the admin adds one', 'ad', $q$insert into public.project_price_trends (project_id, month, price_per_sqft) values ('{pr1}', '2026-09-01', 9000)$q$, 'yes'),
  ('project_price_trends: a builder cannot delete one', 'ba', $q$delete from public.project_price_trends where id = '{t1}'$q$, 'no'),
  ('project_price_trends: the admin deletes one', 'ad', $q$delete from public.project_price_trends where id = '{t2}'$q$, 'yes'),
  -- project_leads: the builder (or the admin) changes the status of their own project's leads, and nothing else about them
  ('project_leads: a builder moves a lead of their project on', 'ba', $q$update public.project_leads set status = 'contacted' where id = '{l1}'$q$, 'yes'),
  ('project_leads: another builder cannot', 'bb', $q$update public.project_leads set status = 'contacted' where id = '{l1}'$q$, 'no'),
  ('project_leads: an inactive builder cannot', 'bc', $q$update public.project_leads set status = 'contacted' where id = '{l1}'$q$, 'no'),
  ('project_leads: a customer cannot', 'ca', $q$update public.project_leads set status = 'contacted' where id = '{l1}'$q$, 'no'),
  ('project_leads: a visitor cannot', 'anon', $q$update public.project_leads set status = 'contacted' where id = '{l1}'$q$, 'no'),
  ('project_leads: the admin moves a lead on', 'ad', $q$update public.project_leads set status = 'contacted' where id = '{l1}'$q$, 'yes'),
  ('project_leads: a builder cannot change a lead''s name', 'ba', $q$update public.project_leads set name = 'Matrix' where id = '{l1}'$q$, 'no'),
  -- project_events: written by the server only
  ('project_events: the admin cannot edit one', 'ad', $q$update public.project_events set event_type = 'view' where project_id = '{pr1}'$q$, 'no'),
  ('project_events: a builder cannot delete one', 'ba', $q$delete from public.project_events where project_id = '{pr1}'$q$, 'no'),
  ('project_events: a customer cannot add one', 'ca', $q$insert into public.project_events (project_id, event_type) values ('{pr1}', 'view')$q$, 'no'),
  ('project_events: a visitor cannot add one', 'anon', $q$insert into public.project_events (project_id, event_type) values ('{pr1}', 'view')$q$, 'no'),
  -- forms: the admin alone writes
  ('forms: the admin adds a form', 'ad', $q$insert into public.forms (name, slug, kind) values ('Matrix new form', 'matrix-new-form', 'contact')$q$, 'yes'),
  ('forms: a customer cannot add one', 'ca', $q$insert into public.forms (name, slug, kind) values ('Matrix new form', 'matrix-new-form', 'contact')$q$, 'no'),
  ('forms: a builder cannot add one', 'ba', $q$insert into public.forms (name, slug, kind) values ('Matrix new form', 'matrix-new-form', 'contact')$q$, 'no'),
  ('forms: a visitor cannot add one', 'anon', $q$insert into public.forms (name, slug, kind) values ('Matrix new form', 'matrix-new-form', 'contact')$q$, 'no'),
  ('forms: the admin edits a form', 'ad', $q$update public.forms set name = 'Matrix form two' where id = '{f1}'$q$, 'yes'),
  ('forms: a customer cannot edit one', 'ca', $q$update public.forms set name = 'Matrix form two' where id = '{f1}'$q$, 'no'),
  ('forms: the admin deletes a form', 'ad', $q$delete from public.forms where id = '{f2}'$q$, 'yes'),
  ('forms: a customer cannot delete one', 'ca', $q$delete from public.forms where id = '{f2}'$q$, 'no'),
  -- crm_integrations: the admin alone, and never through a table the admin has no grant on
  ('crm_integrations: the admin edits a connection', 'ad', $q$update public.crm_integrations set name = 'Matrix CRM two' where id = '{ci1}'$q$, 'yes'),
  ('crm_integrations: a builder cannot', 'ba', $q$update public.crm_integrations set name = 'Matrix CRM two' where id = '{ci1}'$q$, 'no'),
  ('crm_integrations: a customer cannot', 'ca', $q$update public.crm_integrations set name = 'Matrix CRM two' where id = '{ci1}'$q$, 'no'),
  ('crm_integrations: the admin adds a connection', 'ad', $q$insert into public.crm_integrations (name, base_url) values ('Matrix CRM new', 'https://crm-new.example.test')$q$, 'yes'),
  ('crm_integrations: a builder cannot add one', 'ba', $q$insert into public.crm_integrations (name, base_url) values ('Matrix CRM new', 'https://crm-new.example.test')$q$, 'no'),
  ('crm_integrations: the admin deletes a connection', 'ad', $q$delete from public.crm_integrations where id = '{ci1}'$q$, 'yes'),
  ('crm_integrations: a builder cannot delete one', 'ba', $q$delete from public.crm_integrations where id = '{ci1}'$q$, 'no'),
  -- tables only the server writes: not even the admin, through a client
  ('form_submissions: the admin cannot delete a submission', 'ad', $q$delete from public.form_submissions$q$, 'no'),
  ('crm_api_logs: the admin cannot change a log line', 'ad', $q$update public.crm_api_logs set outcome = 'failed'$q$, 'no'),
  ('audit_log: the admin cannot delete an entry', 'ad', $q$delete from public.audit_log$q$, 'no'),
  ('crm_integration_secrets: the admin cannot read them to change them', 'ad', $q$update public.crm_integration_secrets set api_key = 'x'$q$, 'no'),
  -- builder_research_pages: "Read again" deletes a builder's own saved copies; only the server writes them
  ('builder_research_pages: a builder deletes its own copies', 'ba', $q$delete from public.builder_research_pages where url = 'https://matrix-a.example/copy'$q$, 'yes'),
  ('builder_research_pages: another builder cannot', 'bb', $q$delete from public.builder_research_pages where url = 'https://matrix-a.example/copy'$q$, 'no'),
  ('builder_research_pages: a customer cannot', 'ca', $q$delete from public.builder_research_pages where url = 'https://matrix-a.example/copy'$q$, 'no'),
  ('builder_research_pages: the admin deletes a builder''s copies', 'ad', $q$delete from public.builder_research_pages where url = 'https://matrix-a.example/copy'$q$, 'yes'),
  ('builder_research_pages: a builder cannot write a copy', 'ba', $q$update public.builder_research_pages set body = 'x' where url = 'https://matrix-a.example/copy'$q$, 'no'),
  -- Buyer interest (ADR-226): only the server and the database's own functions write these
  ('interest_actions: a customer cannot add points', 'ca', $q$insert into public.interest_actions (user_id, project_id, action, points, source) values ('{uC1}', '{pr1}', 'saved', 3, 'site')$q$, 'no'),
  ('interest_actions: the admin cannot delete points', 'ad', $q$delete from public.interest_actions where user_id = '{uC1}'$q$, 'no'),
  ('interest_states: a customer cannot clear their own pause', 'ca', $q$update public.interest_states set paused_until = null where user_id = '{uC1}'$q$, 'no'),
  ('interest_shares: the admin cannot write a share directly', 'ad', $q$insert into public.interest_shares (user_id, project_id, builder_id, referral_kind) values ('{uC2}', '{pr1}', '{BA}', 'interest')$q$, 'no'),
  ('interest_shares: a builder cannot read or change a share', 'ba', $q$update public.interest_shares set note = 'x' where user_id = '{uC1}'$q$, 'no'),
  -- lead_inbox: only the admin's functions write it; the builder of the project can neither read nor change it
  ('lead_inbox: the admin cannot write an inbox lead directly', 'ad', $q$update public.lead_inbox set campaign = 'x' where campaign = 'matrix_probe'$q$, 'no'),
  ('lead_inbox: the project''s builder cannot change it', 'ba', $q$update public.lead_inbox set campaign = 'x' where campaign = 'matrix_probe'$q$, 'no'),
  ('lead_inbox: a customer cannot add one', 'ca', $q$insert into public.lead_inbox (source, name, phone) values ('other', 'Matrix', '919100000001')$q$, 'no'),
  -- ad_lead_forms: the admin alone links an ad form to a project
  ('ad_lead_forms: the admin moves a link', 'ad', $q$update public.ad_lead_forms set project_id = '{pr3}' where form_id = 'matrix_probe'$q$, 'yes'),
  ('ad_lead_forms: the project''s builder cannot', 'ba', $q$update public.ad_lead_forms set active = false where form_id = 'matrix_probe'$q$, 'no'),
  ('ad_lead_forms: the admin adds a link', 'ad', $q$insert into public.ad_lead_forms (platform, form_id, project_id) values ('meta', 'matrix_new', '{pr1}')$q$, 'yes'),
  ('ad_lead_forms: a builder cannot add one', 'ba', $q$insert into public.ad_lead_forms (platform, form_id, project_id) values ('meta', 'matrix_new', '{pr1}')$q$, 'no'),
  ('ad_lead_forms: a customer cannot add one', 'ca', $q$insert into public.ad_lead_forms (platform, form_id, project_id) values ('meta', 'matrix_new', '{pr1}')$q$, 'no'),
  ('ad_lead_forms: the admin removes a link', 'ad', $q$delete from public.ad_lead_forms where form_id = 'matrix_probe'$q$, 'yes'),
  ('ad_lead_forms: a builder cannot remove one', 'ba', $q$delete from public.ad_lead_forms where form_id = 'matrix_probe'$q$, 'no');

select plan((
  (select count(*) from exp_grants) * 3
  + 1
  + (select count(*) from exp_vis)
  + (select count(*) from exp_write)
)::int);

-- Layer 1
select is(
  pg_temp.privileges(c.who, c.t),
  c.expected,
  'privileges: ' || c.who || ' on ' || c.t
)
from (
  select g.t, r.who,
         case r.who when 'anon' then g.anon when 'authenticated' then g.authed else g.service end as expected
  from exp_grants as g
  cross join (values ('anon'), ('authenticated'), ('service_role')) as r(who)
  order by g.t, r.who
  offset 0
) as c;

-- Every public table is in the matrix, and the matrix names no table that is not there.
select is(
  (select coalesce(string_agg(name, ', ' order by name), '') from (
     (select tablename::text as name from pg_tables where schemaname = 'public'
      except select t from exp_grants)
     union all
     (select t from exp_grants
      except select tablename::text from pg_tables where schemaname = 'public')
   ) as different),
  '',
  'inventory: every public table has a row in the matrix, and no row names a table that is gone'
);

-- Layer 2
select is(
  pg_temp.sees(e.who, e.t),
  e.seen,
  'sees: ' || e.who || ' reads ' || e.t || ' [' || e.seen || ']'
)
from (
  select t, who, seen from exp_vis
  order by t, array_position(array['anon', 'ca', 'cb', 'ba', 'bb', 'bc', 'ad'], who)
  offset 0
) as e;

-- Layer 3
select is(
  case when w.result like 'no%' then 'no' else w.result end,
  w.expected,
  w.label || ' [' || w.who || ': ' || w.result || ']'
)
from (
  select n, label, who, expected, pg_temp.try(who, stmt) as result
  from (select * from exp_write order by n offset 0) as ordered
  offset 0
) as w;

select * from finish();
rollback;

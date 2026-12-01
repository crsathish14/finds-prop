-- The admin's Lead inbox (ADR-229). Tests: DB-RLS-lead-inbox, DB-FN-admin_save_inbox_lead,
-- DB-FN-admin_send_inbox_lead, DB-FN-admin_discard_inbox_lead, DB-FN-admin_inbox_duplicates, DB-RET-lead-inbox.
begin;
select plan(48);

-- ad is the reserved admin; b1 owns builder A and project pr1; b2 owns builder B; c1 is a customer.
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000ad', 'support@drizzlemarketings.com', now()),
  ('00000000-0000-4000-8000-0000000000b1', 'a@builders.example', now()),
  ('00000000-0000-4000-8000-0000000000b2', 'b@builders.example', now());
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000c1', '919100000001', now());
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-0000000000b1', 'builder'),
  ('00000000-0000-4000-8000-0000000000b2', 'builder');
insert into public.builders (id, user_id, email, name, active) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-8000-0000000000b1', 'a@builders.example', 'Builder A', true),
  ('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-8000-0000000000b2', 'b@builders.example', 'Builder B', true);
insert into public.projects (id, slug, name, builder_id, locality, moderation, published, moderated_at) values
  ('00000000-0000-4000-c000-000000000001', 'inbox-one', 'Inbox One', '00000000-0000-4000-b000-000000000001', 'Adyar', 'approved', true, now());

-- Privileges: the table is read through the admin's policy only; nobody writes it from a client.
select ok(
  (select relrowsecurity from pg_class where oid = 'public.lead_inbox'::regclass),
  'row level security is on'
);
select ok(not has_table_privilege('anon', 'public.lead_inbox', 'select'), 'a visitor has no grant');
select ok(
  not has_table_privilege('authenticated', 'public.lead_inbox', 'insert')
    and not has_table_privilege('authenticated', 'public.lead_inbox', 'update')
    and not has_table_privilege('authenticated', 'public.lead_inbox', 'delete'),
  'a signed-in client cannot write the inbox'
);
select ok(
  not has_function_privilege('anon', 'public.admin_save_inbox_lead(text, uuid, uuid, date, text, text, text, text, text, text)', 'execute')
    and not has_function_privilege('anon', 'public.admin_send_inbox_lead(uuid)', 'execute')
    and not has_function_privilege('anon', 'public.admin_discard_inbox_lead(uuid, text)', 'execute')
    and not has_function_privilege('anon', 'public.admin_inbox_duplicates(uuid, text, uuid)', 'execute'),
  'a visitor cannot call the inbox functions'
);

-- A builder and a customer are refused by every function.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);
select throws_ok(
  $$select public.admin_save_inbox_lead(p_kind => 'enquiry', p_project_id => '00000000-0000-4000-c000-000000000001',
      p_name => 'Ravi Kumar', p_phone => '919800000001', p_source => 'phone_call')$$,
  '42501', null, 'a builder cannot save an inbox lead'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated"}', true);
select throws_ok(
  $$select public.admin_save_inbox_lead(p_kind => 'enquiry', p_name => 'Ravi Kumar', p_phone => '919800000001',
      p_source => 'other')$$,
  '42501', null, 'a customer cannot save an inbox lead'
);
select throws_ok(
  $$select * from public.admin_inbox_duplicates('00000000-0000-4000-c000-000000000001', '919800000001')$$,
  '42501', null, 'a customer cannot ask for duplicates'
);
reset role;

-- The admin saves a manual lead. `saved` is the test's own note of the ids it made.
create temp table saved (name text primary key, id uuid not null);
grant all on saved to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);
insert into saved
select 'one', public.admin_save_inbox_lead(
  p_kind => 'enquiry', p_project_id => '00000000-0000-4000-c000-000000000001', p_name => '  Ravi Kumar ',
  p_phone => '919800000001', p_email => ' ravi@example.com ', p_message => 'Wants 2 BHK', p_source => 'meta_ad',
  p_campaign => 'Dec campaign'
);
select results_eq(
  $$select origin, source, campaign, kind, name, phone, email, state, created_by::text
    from public.lead_inbox where id = (select id from saved where name = 'one')$$,
  $$values ('manual'::text, 'meta_ad'::text, 'Dec campaign'::text, 'enquiry'::text, 'Ravi Kumar'::text,
            '919800000001'::text, 'ravi@example.com'::text, 'waiting'::text,
            '00000000-0000-4000-8000-0000000000ad'::text)$$,
  'a manual lead is stored trimmed, waiting, with its source and the admin who typed it'
);
select is(
  (select count(*)::int from public.project_leads where phone = '919800000001'),
  0,
  'a saved lead is not a project lead yet'
);
select throws_ok(
  $$select public.admin_save_inbox_lead(p_kind => 'enquiry', p_phone => '919800000001', p_source => 'other')$$,
  '22023', 'lead_inbox.name', 'a manual lead needs a name'
);
select throws_ok(
  $$select public.admin_save_inbox_lead(p_kind => 'enquiry', p_name => 'Ravi', p_source => 'other')$$,
  '22023', 'lead_inbox.phone', 'a manual lead needs a phone'
);
select throws_ok(
  $$select public.admin_save_inbox_lead(p_kind => 'enquiry', p_name => 'Ravi', p_phone => '98-00', p_source => 'other')$$,
  '22023', 'lead_inbox.phone', 'a phone is digits only'
);
select throws_ok(
  $$select public.admin_save_inbox_lead(p_kind => 'enquiry', p_name => 'Ravi', p_phone => '919800000001',
      p_source => 'email')$$,
  '22023', 'lead_inbox.source', 'the source is one of the six'
);
select throws_ok(
  $$select public.admin_save_inbox_lead(p_kind => 'referral', p_name => 'Ravi', p_phone => '919800000001',
      p_source => 'other')$$,
  '22023', 'lead_inbox.kind', 'a referral is not an inbox lead'
);
select throws_ok(
  $$select public.admin_save_inbox_lead(p_kind => 'site_visit', p_visit_date => current_date - 400, p_name => 'Ravi',
      p_phone => '919800000001', p_source => 'other')$$,
  '22023', 'lead_inbox.visit_date', 'a visit date is from today to a year ahead'
);
select throws_ok(
  $$select public.admin_save_inbox_lead(p_kind => 'enquiry', p_project_id => '00000000-0000-4000-c000-0000000000ff',
      p_name => 'Ravi', p_phone => '919800000001', p_source => 'other')$$,
  'P0002', 'lead_inbox.project_not_found', 'an unknown project is refused'
);
select throws_ok(
  $$select public.admin_save_inbox_lead(p_kind => 'enquiry', p_name => 'Ravi', p_phone => '919800000001',
      p_source => 'other', p_campaign => repeat('c', 121))$$,
  '22023', 'lead_inbox.campaign', 'a campaign is at most 120 characters'
);

-- A lead with no project yet can be saved, then fixed by an edit.
insert into saved
select 'two', public.admin_save_inbox_lead(p_kind => 'site_visit', p_name => 'Meena', p_phone => '919800000002',
  p_source => 'whatsapp');
select is(
  (select project_id from public.lead_inbox where id = (select id from saved where name = 'two')),
  null,
  'a lead may wait without a project'
);
select throws_ok(
  $$select public.admin_send_inbox_lead((select id from saved where name = 'two'))$$,
  'P0001', 'lead_inbox.no_project', 'a lead without a project cannot be sent'
);
select lives_ok(
  $$select public.admin_save_inbox_lead(p_kind => 'site_visit', p_id => (select id from saved where name = 'two'),
      p_project_id => '00000000-0000-4000-c000-000000000001', p_name => 'Meena S', p_phone => '919800000002',
      p_message => 'Sunday', p_source => 'whatsapp', p_campaign => 'Walk-in week')$$,
  'the admin corrects a waiting lead'
);
select throws_ok(
  $$select public.admin_send_inbox_lead((select id from saved where name = 'two'))$$,
  '22023', 'lead_inbox.visit_date', 'a site visit needs a date before it is sent'
);
select results_eq(
  $$select name, message, campaign, updated_by::text from public.lead_inbox where id = (select id from saved where name = 'two')$$,
  $$values ('Meena S'::text, 'Sunday'::text, 'Walk-in week'::text, '00000000-0000-4000-8000-0000000000ad'::text)$$,
  'the correction is stored with who made it'
);

-- Sending.
select isnt(
  public.admin_send_inbox_lead((select id from saved where name = 'one')),
  null,
  'the admin sends a waiting lead and gets the project lead''s id'
);
select results_eq(
  $$select lead.project_id::text, lead.kind, lead.name, lead.phone, lead.email, lead.message, lead.status,
           lead.visitor_hash is null
    from public.project_leads as lead
    join public.lead_inbox as inbox on inbox.project_lead_id = lead.id
    where inbox.id = (select id from saved where name = 'one')$$,
  $$values ('00000000-0000-4000-c000-000000000001'::text, 'enquiry'::text, 'Ravi Kumar'::text, '919800000001'::text,
            'ravi@example.com'::text, 'Wants 2 BHK'::text, 'new'::text, true)$$,
  'the project lead looks like a website lead: no visitor, status New'
);
select results_eq(
  $$select state, sent_by::text, sent_at is not null from public.lead_inbox where id = (select id from saved where name = 'one')$$,
  $$values ('sent'::text, '00000000-0000-4000-8000-0000000000ad'::text, true)$$,
  'the inbox lead is sent, with who sent it and when'
);
select throws_ok(
  $$select public.admin_send_inbox_lead((select id from saved where name = 'one'))$$,
  '23505', 'lead_inbox.already_sent', 'a lead is sent once only'
);
select throws_ok(
  $$select public.admin_save_inbox_lead(p_kind => 'enquiry', p_id => (select id from saved where name = 'one'),
      p_name => 'Ravi', p_phone => '919800000001', p_source => 'other')$$,
  'P0001', 'lead_inbox.not_waiting', 'a sent lead cannot be edited'
);
select throws_ok(
  $$select public.admin_discard_inbox_lead((select id from saved where name = 'one'), 'spam')$$,
  '23505', 'lead_inbox.already_sent', 'a sent lead cannot be discarded'
);
select is(
  (select count(*)::int from public.audit_log
   where action in ('lead_inbox.created', 'lead_inbox.edited', 'lead_inbox.sent')),
  4,
  'saves, the edit and the send are audited'
);
select ok(
  (select bool_and(diff::text !~ '(Ravi|919800000001|example\.com|Wants|Dec campaign)') from public.audit_log
   where action like 'lead_inbox.%'),
  'the audit holds no name, phone, email, message or campaign'
);

-- Duplicates: the sent lead counts for 30 days; another waiting lead for the same pair counts too.
insert into saved
select 'three', public.admin_save_inbox_lead(
  p_kind => 'enquiry', p_project_id => '00000000-0000-4000-c000-000000000001', p_name => 'Ravi again',
  p_phone => '919800000001', p_source => 'google_ad'
);
select results_eq(
  $$select last_lead_at is not null, waiting
    from public.admin_inbox_duplicates('00000000-0000-4000-c000-000000000001', '919800000001')$$,
  $$values (true, 1)$$,
  'the warning sees the recent lead and the other waiting one'
);
select results_eq(
  $$select last_lead_at is not null, waiting
    from public.admin_inbox_duplicates('00000000-0000-4000-c000-000000000001', '919800000001',
      (select id from saved where name = 'three'))$$,
  $$values (true, 0)$$,
  'the lead being checked is not its own duplicate'
);
select results_eq(
  $$select last_lead_at is null, waiting
    from public.admin_inbox_duplicates('00000000-0000-4000-c000-000000000001', '919800000077')$$,
  $$values (true, 0)$$,
  'a new number has no duplicate'
);

-- Discarding.
select throws_ok(
  $$select public.admin_discard_inbox_lead((select id from saved where name = 'three'), 'boring')$$,
  '22023', 'lead_inbox.reason', 'a discard needs one of the five reasons'
);
select lives_ok(
  $$select public.admin_discard_inbox_lead((select id from saved where name = 'three'), 'duplicate')$$,
  'the admin discards a waiting lead'
);
select results_eq(
  $$select state, discard_reason, discarded_by::text from public.lead_inbox where id = (select id from saved where name = 'three')$$,
  $$values ('discarded'::text, 'duplicate'::text, '00000000-0000-4000-8000-0000000000ad'::text)$$,
  'it keeps its reason and who discarded it'
);
select throws_ok(
  $$select public.admin_send_inbox_lead((select id from saved where name = 'three'))$$,
  'P0001', 'lead_inbox.not_waiting', 'a discarded lead cannot be sent'
);
select throws_ok(
  $$select public.admin_send_inbox_lead('00000000-0000-4000-a000-0000000000ff')$$,
  'P0002', 'lead_inbox.not_found', 'an unknown inbox lead is not found'
);
select is((select count(*)::int from public.lead_inbox), 3, 'the admin reads the whole inbox');
reset role;

-- The builder of the project sees the lead that was sent, and nothing of the inbox.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);
select is((select count(*)::int from public.lead_inbox), 0, 'a builder reads nothing of the inbox');
select is(
  (select count(*)::int from public.project_leads where phone = '919800000001'),
  1,
  'the builder sees the lead that was sent'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b2", "role": "authenticated"}', true);
select is(
  (select count(*)::int from public.project_leads where phone = '919800000001'),
  0,
  'another builder does not'
);
reset role;

select is(
  (select count(*)::int from public.project_leads where phone = '919800000001' and user_id is null),
  1,
  'the sent lead names no account'
);

-- Platform leads: one per platform lead id, and the source follows the platform.
insert into public.lead_inbox (origin, platform_lead_id, source, name, phone, state)
values ('google', 'g-1', 'google_ad', 'Test Lead', '919800000003', 'test');
select throws_ok(
  $$insert into public.lead_inbox (origin, platform_lead_id, source) values ('google', 'g-1', 'google_ad')$$,
  '23505', null, 'the same platform lead is stored once'
);
select throws_ok(
  $$insert into public.lead_inbox (origin, platform_lead_id, source) values ('meta', 'm-1', 'google_ad')$$,
  '23514', null, 'a Meta lead''s source is Meta'
);
select throws_ok(
  $$insert into public.lead_inbox (origin, source) values ('meta', 'meta_ad')$$,
  '23514', null, 'a platform lead keeps the platform''s id'
);

-- Retention: a test or discarded lead goes after 90 days; a waiting one stays until 24 months.
alter table public.lead_inbox disable trigger lead_inbox_updated_at;
update public.lead_inbox set updated_at = now() - interval '91 days' where state in ('test', 'discarded');
update public.lead_inbox set created_at = now() - interval '91 days' where id = (select id from saved where name = 'two');
alter table public.lead_inbox enable trigger lead_inbox_updated_at;
select is((public.run_retention() ->> 'lead_inbox')::int, 2, 'the retention job deletes old test and discarded leads');
select is(
  (select count(*)::int from public.lead_inbox where id = (select id from saved where name = 'two')),
  1,
  'a waiting lead is kept'
);

select * from finish();
rollback;

-- Ad lead forms and leads sent by Meta and Google (ADR-229, part B). Tests: DB-RLS-ad-lead-forms,
-- DB-FN-record_ad_lead.
begin;
select plan(27);

-- ad is the reserved admin; b1 owns builder A and project pr1; c1 is a customer.
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000ad', 'support@drizzlemarketings.com', now()),
  ('00000000-0000-4000-8000-0000000000b1', 'a@builders.example', now());
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000c1', '919100000001', now());
insert into public.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000b1', 'builder');
insert into public.builders (id, user_id, email, name, active) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-8000-0000000000b1', 'a@builders.example', 'Builder A', true);
insert into public.projects (id, slug, name, builder_id, locality, moderation, published, moderated_at) values
  ('00000000-0000-4000-c000-000000000001', 'ad-form-one', 'Ad Form One', '00000000-0000-4000-b000-000000000001', 'Adyar', 'approved', true, now()),
  ('00000000-0000-4000-c000-000000000002', 'ad-form-two', 'Ad Form Two', '00000000-0000-4000-b000-000000000001', 'Adyar', 'approved', true, now());

-- Privileges.
select ok(
  (select relrowsecurity from pg_class where oid = 'public.ad_lead_forms'::regclass),
  'row level security is on'
);
select ok(not has_table_privilege('anon', 'public.ad_lead_forms', 'select'), 'a visitor has no grant');
select ok(
  not has_function_privilege('anon', 'public.record_ad_lead(text, text, text, text, text, text, text, text, boolean)', 'execute')
    and not has_function_privilege('authenticated', 'public.record_ad_lead(text, text, text, text, text, text, text, text, boolean)', 'execute'),
  'neither a visitor nor a signed-in person can record an ad lead'
);
select ok(
  has_function_privilege('service_role', 'public.record_ad_lead(text, text, text, text, text, text, text, text, boolean)', 'execute'),
  'the server can'
);

-- The admin links forms; a builder or a customer cannot.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);
select lives_ok(
  $$insert into public.ad_lead_forms (platform, form_id, project_id, label)
    values ('google', '1234567890', '00000000-0000-4000-c000-000000000001', 'Dec Google form')$$,
  'the admin links a Google form to a project'
);
select lives_ok(
  $$insert into public.ad_lead_forms (platform, form_id, project_id)
    values ('meta', '1234567890', '00000000-0000-4000-c000-000000000002')$$,
  'the same form id on the other platform is another form'
);
select lives_ok(
  $$insert into public.ad_lead_forms (platform, form_id, project_id, active)
    values ('meta', '555', '00000000-0000-4000-c000-000000000001', false)$$,
  'a link may be switched off'
);
select throws_ok(
  $$insert into public.ad_lead_forms (platform, form_id, project_id)
    values ('google', '1234567890', '00000000-0000-4000-c000-000000000002')$$,
  '23505', null, 'one form points to one project only'
);
select throws_ok(
  $$insert into public.ad_lead_forms (platform, form_id, project_id)
    values ('google', 'bad id!', '00000000-0000-4000-c000-000000000002')$$,
  '23514', null, 'a form id is letters, digits and simple marks only'
);
select is((select count(*)::int from public.ad_lead_forms), 3, 'the admin reads every link');

select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);
select is((select count(*)::int from public.ad_lead_forms), 0, 'the project''s builder reads no link');
select throws_ok(
  $$insert into public.ad_lead_forms (platform, form_id, project_id)
    values ('google', '999', '00000000-0000-4000-c000-000000000001')$$,
  '42501', null, 'a builder cannot link a form'
);
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated"}', true);
select is((select count(*)::int from public.ad_lead_forms), 0, 'a customer reads no link');
reset role;

select is(
  (select count(*)::int from public.audit_log where action = 'ad_lead_form.created' and diff ? 'project_id'),
  3,
  'each link is audited with its project'
);

-- The server records ad leads.
create temp table saved (name text primary key, id uuid);
grant all on saved to service_role, authenticated;
-- The webhooks call with no signed-in person.
select set_config('request.jwt.claims', '{"role": "service_role"}', true);
set local role service_role;
insert into saved
select 'linked', public.record_ad_lead(
  p_platform => 'google', p_lead_id => 'g-lead-1', p_form_id => '1234567890', p_name => ' Ravi Kumar ',
  p_phone => '919800000001', p_email => 'ravi@example.com', p_message => 'Budget: 80 lakh', p_campaign => 'Dec search'
);
insert into saved
select 'again', public.record_ad_lead(p_platform => 'google', p_lead_id => 'g-lead-1', p_form_id => '1234567890');
insert into saved
select 'unlinked', public.record_ad_lead(p_platform => 'google', p_lead_id => 'g-lead-2', p_form_id => '777',
  p_name => 'A', p_phone => '+91 98000 00002', p_message => repeat('x', 1200));
insert into saved
select 'off', public.record_ad_lead(p_platform => 'meta', p_lead_id => 'm-lead-1', p_form_id => '555',
  p_name => 'Meena', p_phone => '919800000003');
insert into saved
select 'test', public.record_ad_lead(p_platform => 'meta', p_lead_id => 'm-lead-2', p_form_id => '1234567890',
  p_name => 'Test Lead', p_phone => '919800000004', p_is_test => true);
select throws_ok(
  $$select public.record_ad_lead(p_platform => 'linkedin', p_lead_id => 'l-1')$$,
  '22023', null, 'only Meta and Google'
);
select throws_ok(
  $$select public.record_ad_lead(p_platform => 'google', p_lead_id => '  ')$$,
  '22023', null, 'a lead without the platform''s id is refused'
);
reset role;

select results_eq(
  $$select origin, source, platform_lead_id, platform_form_id, project_id::text, kind, name, phone, email, message,
           campaign, state, created_by::text
    from public.lead_inbox where id = (select id from saved where name = 'linked')$$,
  $$values ('google'::text, 'google_ad'::text, 'g-lead-1'::text, '1234567890'::text,
            '00000000-0000-4000-c000-000000000001'::text, 'enquiry'::text, 'Ravi Kumar'::text, '919800000001'::text,
            'ravi@example.com'::text, 'Budget: 80 lakh'::text, 'Dec search'::text, 'waiting'::text, null::text)$$,
  'a lead from a linked form waits in the inbox with its project, as an enquiry'
);
select is((select id from saved where name = 'again'), null, 'the same lead sent again returns nothing');
select is(
  (select count(*)::int from public.lead_inbox where platform_lead_id = 'g-lead-1'),
  1,
  'and is stored once'
);
select results_eq(
  $$select project_id, name, phone, char_length(message), state
    from public.lead_inbox where id = (select id from saved where name = 'unlinked')$$,
  $$values (null::uuid, null::text, null::text, 1000, 'waiting'::text)$$,
  'an unlinked form has no project; a bad name or phone is left out and a long message cut, not refused'
);
select is(
  (select project_id from public.lead_inbox where id = (select id from saved where name = 'off')),
  null,
  'a switched-off link gives no project'
);
select is(
  (select state from public.lead_inbox where id = (select id from saved where name = 'test')),
  'test',
  'a platform''s test lead is stored as test'
);
select is(
  (select count(*)::int from public.audit_log
   where action = 'lead_inbox.received' and actor_role = 'system'
     and entity_id in (select id::text from saved where id is not null)
     and not (diff ?| array['name', 'phone', 'email', 'message', 'campaign'])),
  4,
  'each new ad lead is audited by the system, without personal details'
);

-- The admin sends an ad lead like any other; a test lead never.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);
select throws_ok(
  $$select public.admin_send_inbox_lead((select id from saved where name = 'test'))$$,
  'P0001', 'lead_inbox.not_waiting', 'a test lead cannot be sent'
);
select lives_ok(
  $$select public.admin_send_inbox_lead((select id from saved where name = 'linked'))$$,
  'the admin sends a linked ad lead'
);
reset role;
select is(
  (select count(*)::int from public.project_leads
   where project_id = '00000000-0000-4000-c000-000000000001' and phone = '919800000001' and user_id is null),
  1,
  'it becomes the project''s lead'
);

-- A project's links go with the project.
delete from public.projects where id = '00000000-0000-4000-c000-000000000002';
select is(
  (select count(*)::int from public.ad_lead_forms where project_id = '00000000-0000-4000-c000-000000000002'),
  0,
  'deleting a project removes its links'
);

select * from finish();
rollback;

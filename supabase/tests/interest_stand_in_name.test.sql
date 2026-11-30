-- Buyer interest (ADR-226), owner 30 Nov 2026: a customer with no name in their profile is shared as
-- "findsprop customer"; one with a name keeps it. Tests: DB-FN-admin_share_interest-stand-in.
begin;
select plan(5);

insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000c1', '919100000001', now()),
  ('00000000-0000-4000-8000-0000000000c2', '919100000002', now());
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000b1', 'builder1@example.test', now()),
  ('00000000-0000-4000-8000-0000000000ad', 'support@drizzlemarketings.com', now());
-- c1 skipped the name at sign-in (a blank one counts as none); c2 gave one.
update public.profiles set builder_contact = true, full_name = null
where id = '00000000-0000-4000-8000-0000000000c1';
update public.profiles set builder_contact = true, full_name = 'Arun Kumar'
where id = '00000000-0000-4000-8000-0000000000c2';
insert into public.user_roles (user_id, role) values ('00000000-0000-4000-8000-0000000000b1', 'builder');
insert into public.builders (id, user_id, email, name) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-8000-0000000000b1', 'builder1@example.test', 'Kadal Homes');
insert into public.projects (id, slug, name, builder_id, locality, moderation, published, moderated_at) values
  ('00000000-0000-4000-c000-000000000001', 'kadal-vista', 'Kadal Vista', '00000000-0000-4000-b000-000000000001', 'OMR Navalur', 'approved', true, now()),
  ('00000000-0000-4000-c000-000000000002', 'kadal-bay', 'Kadal Bay', '00000000-0000-4000-b000-000000000001', 'OMR Navalur', 'approved', true, now());

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);
select ok(
  public.admin_share_interest('00000000-0000-4000-8000-0000000000c1', 'project', 'kadal-vista', null) is not null,
  'a customer with no name is sent'
);
select ok(
  public.admin_share_interest('00000000-0000-4000-8000-0000000000c2', 'project', 'kadal-bay', null) is not null,
  'a customer with a name is sent'
);
reset role;

select results_eq(
  $$select name, phone from public.project_leads
    where project_id = '00000000-0000-4000-c000-000000000001' and kind = 'referral'$$,
  $$values ('findsprop customer'::text, '919100000001'::text)$$,
  'the builder gets the stand-in name and the verified phone'
);
select results_eq(
  $$select name from public.project_leads
    where project_id = '00000000-0000-4000-c000-000000000002' and kind = 'referral'$$,
  $$values ('Arun Kumar'::text)$$,
  'a customer with a name is sent under it'
);
select ok(
  (select diff::text !~ 'findsprop customer|Arun' from public.audit_log
   where action = 'interest.shared' order by id desc limit 1),
  'the audit entry still holds no name'
);

select * from finish();
rollback;

-- The line about adding an email shows once ever (ADR-250, amended 14 Dec 2026). Tests: DB-FN-match-emails-no-email-once.
begin;
select plan(9);

-- c1 is remembered and has no email; c2 never agreed to be remembered.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000d1', '919100000011', now()),
  ('00000000-0000-4000-8000-0000000000d2', '919100000012', now());
insert into public.customer_search_needs (user_id, consented_at, areas, city) values
  ('00000000-0000-4000-8000-0000000000d1', now(), array['Porur'], 'Chennai');
insert into public.customer_search_needs (user_id, declined_at) values
  ('00000000-0000-4000-8000-0000000000d2', now());

select ok(
  has_function_privilege('authenticated', 'public.buyer_match_emails_no_email_shown()', 'execute')
  and not has_function_privilege('anon', 'public.buyer_match_emails_no_email_shown()', 'execute'),
  'a signed-in customer may mark the line shown; a visitor may not'
);

set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select throws_ok(
  $$select public.buyer_match_emails_no_email_shown()$$,
  '42501', null, 'a visitor cannot run it'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000d1", "role": "authenticated"}', true);
select is(public.buyer_match_emails_no_email_shown(), true, 'the first time, the line may show');
select is(public.buyer_match_emails_no_email_shown(), false, 'the second time, it may not');
select is(public.buyer_match_emails_no_email_shown(), false, 'nor any time after');

select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000d2", "role": "authenticated"}', true);
select is(public.buyer_match_emails_no_email_shown(), false, 'a customer who is not remembered never gets the line');
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000d3", "role": "authenticated"}', true);
select is(public.buyer_match_emails_no_email_shown(), false, 'nor does a customer with no row');
reset role;

select isnt(
  (select match_emails_no_email_shown_at from public.customer_search_needs
   where user_id = '00000000-0000-4000-8000-0000000000d1'),
  null,
  'the time it was shown is kept'
);
select is(
  (select match_emails_no_email_shown_at from public.customer_search_needs
   where user_id = '00000000-0000-4000-8000-0000000000d2'),
  null,
  'nothing is kept for a customer who is not remembered'
);

select * from finish();
rollback;

-- What the AI chat remembers about a buyer, with consent (ADR-249). Tests: DB-RLS-customer-search-needs,
-- DB-FN-buyer-memory-answer, DB-FN-buyer-memory-learn, DB-FN-buyer-memory-forget, DB-CON-buyer-memory-consent,
-- DB-CON-buyer-memory-no-income, DB-CON-buyer-memory-lists.
begin;
select plan(35);

-- c1 and c2 are customers; ad is the reserved admin.
insert into auth.users (id, phone, phone_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000c1', '919100000001', now()),
  ('00000000-0000-4000-8000-0000000000c2', '919100000002', now());
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000ad', 'support@drizzlemarketings.com', now());

-- The grants: a client reads and deletes; every change goes through the functions.
select ok(
  has_table_privilege('authenticated', 'public.customer_search_needs', 'SELECT')
  and has_table_privilege('authenticated', 'public.customer_search_needs', 'DELETE'),
  'a signed-in client may read and delete'
);
select ok(
  not has_any_column_privilege('authenticated', 'public.customer_search_needs', 'INSERT')
  and not has_any_column_privilege('authenticated', 'public.customer_search_needs', 'UPDATE'),
  'a signed-in client may not write the table directly'
);
select ok(
  not has_any_column_privilege('anon', 'public.customer_search_needs', 'SELECT'),
  'a visitor has no grant at all'
);
select ok(
  not has_function_privilege('anon', 'public.buyer_memory_answer(boolean)', 'execute')
  and not has_function_privilege('anon', 'public.buyer_memory_forget()', 'execute'),
  'a visitor cannot run the functions'
);

-- Nothing without consent.
reset role;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated"}', true);
set local role authenticated;
select is(
  public.buyer_memory_learn(p_areas => array['Porur']),
  false,
  'learning before consent keeps nothing'
);
select is((select count(*)::int from public.customer_search_needs), 0, 'and there is no row');
select throws_ok(
  $$insert into public.customer_search_needs (user_id) values ('00000000-0000-4000-8000-0000000000c1')$$,
  '42501', null, 'a customer cannot write their own row directly'
);

-- Yes, remember.
select lives_ok($$select public.buyer_memory_answer(true)$$, 'a customer agrees');
select ok(
  (select consented_at is not null and declined_at is null from public.customer_search_needs),
  'the consent is kept'
);
select is(
  public.buyer_memory_learn(
    p_areas => array['Porur', 'Valasaravakkam'], p_city => 'Chennai', p_kinds => array['plot'],
    p_budget_max => 4000000, p_deal => 'sale', p_move_in => 'within_6_months',
    p_note => 'Family of four, office in Guindy'
  ),
  true,
  'after consent the needs are kept'
);
select is(
  (select row(areas, city, kinds, budget_min, budget_max, deal, move_in, note)::text from public.customer_search_needs),
  row(array['Porur', 'Valasaravakkam'], 'Chennai', array['plot'], null::bigint, 4000000::bigint, 'sale',
      'within_6_months', 'Family of four, office in Guindy')::text,
  'what was learned is what is read back'
);
select lives_ok($$select public.buyer_memory_learn(p_bedrooms => 2::smallint)$$, 'one more need');
select is(
  (select row(areas, bedrooms)::text from public.customer_search_needs),
  row(array['Porur', 'Valasaravakkam'], 2::smallint)::text,
  'a need that is not given keeps what was there'
);
select throws_ok(
  $$update public.customer_search_needs set city = 'Madurai'$$,
  '42501', null, 'a customer cannot change their row directly'
);

-- Never income, a phone number or an email address.
select throws_ok(
  $$select public.buyer_memory_learn(p_note => 'Salary is 90k a month')$$,
  '23514', null, 'a note about income is refused'
);
select throws_ok(
  $$select public.buyer_memory_learn(p_note => 'Take-home 1.2 lakh')$$,
  '23514', null, 'a note about take-home pay is refused'
);
select throws_ok(
  $$select public.buyer_memory_learn(p_note => 'Call me on 98410 00001')$$,
  '23514', null, 'a note with a phone number is refused'
);
select throws_ok(
  $$select public.buyer_memory_learn(p_note => 'Write to me at me@example.com')$$,
  '23514', null, 'a note with an email address is refused'
);
select throws_ok(
  $$select public.buyer_memory_learn(p_kinds => array['castle'])$$,
  '23514', null, 'a kind the site does not list is refused'
);

-- The lists: newest first, each once, at most 30; a key moves from one list to the other.
select lives_ok(
  $$select public.buyer_memory_learn(
      p_liked => array(select 'home:h' || number from generate_series(1, 35) as number),
      p_liked_kinds => array['apartment']
    )$$,
  'thirty-five liked homes at once'
);
select is(
  (select row(cardinality(liked), liked[1], liked[30])::text from public.customer_search_needs),
  row(30, 'home:h1', 'home:h30')::text,
  'only the first thirty are kept'
);
select lives_ok(
  $$select public.buyer_memory_learn(p_skipped => array['home:h1'])$$,
  'a liked home is said not to be for them'
);
select is(
  (select row('home:h1' = any (liked), skipped)::text from public.customer_search_needs),
  row(false, array['home:h1'])::text,
  'it leaves the liked list and joins the skipped list'
);
select throws_ok(
  $$select public.buyer_memory_learn(p_skipped => array['listing 42'])$$,
  '23514', null, 'a key that is not a listing key is refused'
);

-- Only their own row: not another customer, not the admin, not a visitor.
reset role;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c2", "role": "authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.customer_search_needs), 0, 'another customer sees no row');
delete from public.customer_search_needs where user_id = '00000000-0000-4000-8000-0000000000c1';
select is(public.buyer_memory_learn(p_city => 'Madurai'), false, 'another customer''s learning changes nothing');
reset role;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.customer_search_needs), 0, 'the admin sees no row');
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
select throws_ok($$select * from public.customer_search_needs$$, '42501', null, 'a visitor cannot read it');
reset role;
select is(
  (select city from public.customer_search_needs where user_id = '00000000-0000-4000-8000-0000000000c1'),
  'Chennai',
  'customer one''s row is still there, unchanged'
);

-- No, thanks: only the day is kept.
reset role;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c2", "role": "authenticated"}', true);
set local role authenticated;
select lives_ok($$select public.buyer_memory_answer(false)$$, 'another customer says no');
select ok(
  (select declined_at is not null and consented_at is null and areas = '{}' from public.customer_search_needs),
  'only the no and its day are kept'
);
reset role;
select throws_ok(
  $$update public.customer_search_needs set city = 'Madurai' where user_id = '00000000-0000-4000-8000-0000000000c2'$$,
  '23514', null, 'nothing is remembered without consent, even by the server'
);

-- Forget it.
reset role;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated"}', true);
set local role authenticated;
select is(public.buyer_memory_forget(), true, 'forget removes the row');
select is((select count(*)::int from public.customer_search_needs), 0, 'and nothing is left');
reset role;
select is(
  (select string_agg(action || ':' || coalesce(diff ->> 'remember', '-'), ', ' order by action)
   from public.audit_log
   where entity_type = 'customer_search_needs' and entity_id = '00000000-0000-4000-8000-0000000000c1'),
  'consent.buyer_memory:true, consent.buyer_memory_forget:-',
  'the consent and the forgetting are in the audit log, without a need'
);

select * from finish();
rollback;

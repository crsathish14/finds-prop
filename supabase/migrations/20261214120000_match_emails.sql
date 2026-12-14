-- Daily emails of new matches for a remembered buyer (ADR-250, AI first-time buyer plan step 5b; owner's piece F answer
-- of 29 Nov 2026: daily, only with the customer's opt-in). It builds on `customer_search_needs` (ADR-249): the column
-- `email_matches` was added there, off, for this step.
--
-- Rules (each one here and in the code, each with a named test):
-- - Opt-in only, and only on top of the memory consent: `email_matches` can be true only on a row with `consented_at`
--   (the existing constraint), and only the customer's own button press turns it on, through
--   `buyer_match_emails_answer`, on `auth.uid()`, and only with a verified email on their account.
-- - "No, thanks" keeps the day (`match_emails_declined_at`), so the question waits 90 days, as the memory one does.
-- - The nightly job is the only reader of the opted-in rows and of the email address: `match_email_recipients` runs
--   for the service role alone. It gives the needs as filters, the keys to leave out (skipped and liked) and the time
--   the new listings are counted from: the last day, or the last email when that is later, so a second run on the same
--   night sends nothing twice.
-- - The one-click stop link, checked by the server, turns the emails off through `match_emails_stop` (service role).
-- - No message text, income or listing data is kept here; the email address stays in auth.users.
-- Rollback note: nothing destructive. Fix forward: `select public.disarm_match_emails();`, drop the six functions, then
-- the two columns (the opt-ins are then lost and the customers are asked again).

alter table public.customer_search_needs
  add column match_emails_declined_at timestamptz,
  add column match_emails_sent_at timestamptz;

-- The customer's answer to the question in the chat, from the button they pressed. On needs the memory consent and a
-- verified email; off keeps the day of the decline. The answer says what happened: 'on', 'off', 'no_email' (nothing
-- changed: the account has no verified email) or 'not_remembered' (nothing changed: no memory consent). Audited.
create function public.buyer_match_emails_answer(p_on boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  agreed boolean;
begin
  if me is null then
    raise exception 'match_emails.not_signed_in' using errcode = '42501';
  end if;
  if p_on is null then
    raise exception 'match_emails.bad_answer' using errcode = '22023';
  end if;
  select consented_at is not null into agreed
  from public.customer_search_needs where user_id = me for update;
  if not coalesce(agreed, false) then
    return 'not_remembered';
  end if;
  if p_on and not exists (
    select 1 from auth.users as account
    where account.id = me and account.email_confirmed_at is not null and coalesce(account.email, '') <> ''
  ) then
    return 'no_email';
  end if;
  update public.customer_search_needs
  set email_matches = p_on,
      match_emails_declined_at = case when p_on then null else now() end,
      updated_at = now()
  where user_id = me;
  perform public.audit_write('consent.match_emails', 'customer_search_needs', me::text, jsonb_build_object('on', p_on));
  return case when p_on then 'on' else 'off' end;
end;
$$;

-- For the nightly job only (service role): the opted-in customers with a verified email, a page at a time in the order
-- of their id (`p_after` is the last id of the page before). Each comes with the needs as filters, the keys to leave
-- out, and the time new listings count from.
create function public.match_email_recipients(p_after uuid default null, p_limit integer default 200)
returns table (
  user_id uuid,
  email text,
  areas text[],
  city text,
  kinds text[],
  bedrooms smallint,
  budget_min bigint,
  budget_max bigint,
  deal text,
  status text,
  leave_out text[],
  since timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    needs.user_id,
    account.email::text,
    needs.areas,
    needs.city,
    needs.kinds,
    needs.bedrooms,
    needs.budget_min,
    needs.budget_max,
    needs.deal,
    needs.status,
    needs.skipped || needs.liked,
    greatest(now() - interval '1 day', coalesce(needs.match_emails_sent_at, '-infinity'::timestamptz))
  from public.customer_search_needs as needs
  join auth.users as account on account.id = needs.user_id
  where needs.email_matches
    and needs.consented_at is not null
    and account.email_confirmed_at is not null
    and coalesce(account.email, '') <> ''
    and (p_after is null or needs.user_id > p_after)
  order by needs.user_id
  limit least(greatest(coalesce(p_limit, 200), 1), 500)
$$;

-- The job sent this customer an email now: the next one counts new listings from here.
create function public.match_emails_sent(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.customer_search_needs set match_emails_sent_at = now() where user_id = p_user_id and email_matches
$$;

-- The stop link in an email, after the server checked its signature: the emails go off. True when they were on.
-- Audited, with no actor (the link is not a session).
create function public.match_emails_stop(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  stopped boolean;
begin
  update public.customer_search_needs
  set email_matches = false, match_emails_declined_at = now(), updated_at = now()
  where user_id = p_user_id and email_matches;
  stopped := found;
  if stopped then
    perform public.audit_write('consent.match_emails_stop', 'customer_search_needs', p_user_id::text, '{}'::jsonb);
  end if;
  return stopped;
end;
$$;

-- Starts the daily job at 02:00 UTC (07:30 in India). Same pattern as the media sweep (20261107100000): the job reads the
-- URL and the token each time it runs, so the token is never copied into the job definition, and scheduling again
-- under the same name replaces it. The owner arms it once per environment (runbook ai-match-emails).
create function public.arm_match_emails()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.app_config where key = 'app.public_url')
    or not exists (select 1 from public.internal_cron_tokens where name = 'match_emails')
  then
    raise exception 'match_emails.not_configured';
  end if;
  perform cron.schedule(
    'match-emails',
    '0 2 * * *',
    $job$
      select net.http_post(
        url := (select value from public.app_config where key = 'app.public_url') || '/api/internal/match-emails',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-cron-token', (select token from public.internal_cron_tokens where name = 'match_emails')
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 120000
      )
    $job$
  );
end;
$$;

create function public.disarm_match_emails()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from cron.job where jobname = 'match-emails') then
    perform cron.unschedule('match-emails');
  end if;
end;
$$;

revoke execute on function public.buyer_match_emails_answer(boolean) from public, anon;
grant execute on function public.buyer_match_emails_answer(boolean) to authenticated;
revoke execute on function public.match_email_recipients(uuid, integer) from public, anon, authenticated;
grant execute on function public.match_email_recipients(uuid, integer) to service_role;
revoke execute on function public.match_emails_sent(uuid) from public, anon, authenticated;
grant execute on function public.match_emails_sent(uuid) to service_role;
revoke execute on function public.match_emails_stop(uuid) from public, anon, authenticated;
grant execute on function public.match_emails_stop(uuid) to service_role;
revoke execute on function public.arm_match_emails() from public, anon, authenticated;
grant execute on function public.arm_match_emails() to service_role;
revoke execute on function public.disarm_match_emails() from public, anon, authenticated;
grant execute on function public.disarm_match_emails() to service_role;

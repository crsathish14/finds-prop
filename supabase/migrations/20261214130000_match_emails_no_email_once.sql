-- The line about adding an email shows only once ever per customer (ADR-250 amended; owner, 14 Dec 2026: "approved,
-- show it only once ever"). Until now it showed once per chat to a remembered buyer with no verified email.
--
-- Rules (each one here and in the code, each with a named test):
-- - `match_emails_no_email_shown_at` keeps when the line was shown. It is a fact about the chat, not a need: no text,
--   no address. Like everything else on the row it is kept only with the memory consent, so "No" to the memory and
--   forget it erase it with the rest.
-- - Only the customer's own chat sets it, through `buyer_match_emails_no_email_shown`, on `auth.uid()`, and only once:
--   the function answers true the first time and false after, so two chats at once cannot both show the line.
-- - The yes/no offer for a customer with a verified email is unchanged (once per chat, 90 days after a "No").
-- Rollback note: nothing destructive. Fix forward: drop the function, then the column (the line may then show again).

alter table public.customer_search_needs
  add column match_emails_no_email_shown_at timestamptz;

-- The chat is about to show the line about adding an email: true when it may (the first time ever for this remembered
-- customer), false when it was shown before or the customer is not remembered. Not audited: it records no choice.
create function public.buyer_match_emails_no_email_shown()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'match_emails.not_signed_in' using errcode = '42501';
  end if;
  update public.customer_search_needs
  set match_emails_no_email_shown_at = now()
  where user_id = me and consented_at is not null and match_emails_no_email_shown_at is null;
  return found;
end;
$$;

revoke execute on function public.buyer_match_emails_no_email_shown() from public, anon;
grant execute on function public.buyer_match_emails_no_email_shown() to authenticated;

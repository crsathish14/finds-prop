-- Buyer interest, part 2 (ADR-226): the customer's one-time opt-in, "Let builders and agents contact me" (owner-approved
-- words, 30 Nov 2026). With it on, the admin may share the customer's name and phone with the builder or agent of a
-- home they showed interest in; with it off, only a home the customer asked a call back for can be shared (DPDP Act
-- 2023: the customer's own consent). Turning it off stops every later share at once; what was already shared stays
-- with that builder or agent.
-- Rules:
-- 1. `profiles.builder_contact` (off by default) and `profiles.builder_contact_changed_at`. The customer reads them with
--    the rest of their own profile (the existing select grant and policy); nobody writes them directly: the only
--    column a customer updates stays `full_name`.
-- 2. `set_builder_contact(p_on)`: the signed-in customer turns their own switch on or off (`auth.uid()`, never an id
--    from the browser). A real change is written to the audit log as `consent.builder_contact` with the new value
--    only, so there is a record of when consent was given and withdrawn. Setting the same value again changes nothing.
-- Rollback note: nothing destructive. Fix forward: drop the function, then the two columns.

alter table public.profiles
  add column builder_contact boolean not null default false,
  add column builder_contact_changed_at timestamptz;

create function public.set_builder_contact(p_on boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  changed integer;
begin
  if me is null then
    raise exception 'builder_contact.not_signed_in' using errcode = '42501';
  end if;
  if p_on is null then
    raise exception 'builder_contact.bad_value' using errcode = '22023';
  end if;
  update public.profiles
  set builder_contact = p_on, builder_contact_changed_at = now()
  where id = me and builder_contact is distinct from p_on;
  get diagnostics changed = row_count;
  if changed > 0 then
    -- The new value only: no name, phone or anything else about the customer.
    perform public.audit_write('consent.builder_contact', 'profile', me::text, jsonb_build_object('on', p_on));
  end if;
  return p_on;
end;
$$;

revoke execute on function public.set_builder_contact(boolean) from public, anon;
grant execute on function public.set_builder_contact(boolean) to authenticated;

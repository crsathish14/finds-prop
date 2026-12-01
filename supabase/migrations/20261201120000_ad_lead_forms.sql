-- Ad lead forms and leads sent by Meta and Google (ADR-229, part B of MANUAL_LEAD_ENTRY_PLAN.md, owner, 1 Dec 2026).
-- Rules:
-- 1. The admin links each Meta or Google lead form to exactly one project (unique on platform + form id). A project
--    may have several forms. Only the super admin reads or changes the links.
-- 2. `record_ad_lead` is for the server alone (the webhooks, through the service role). It puts every ad lead in the
--    Lead inbox as waiting, with the linked project when its form is linked and active, or with no project. Nothing
--    reaches a builder until the admin presses "Send to builder" (ADR-229 rule 2).
-- 3. A lead the platform sends twice is stored once (`on conflict do nothing` on origin + platform lead id); the second
--    call returns null.
-- 4. A platform's test lead is stored as `test` and can never be sent.
-- 5. Values from the platform that do not fit are made safe instead of refused, so a lead is never lost: a phone that is
--    not digits becomes null, a too-short name null, long texts are cut. The admin fixes the lead before sending it.
-- 6. The audit entries hold ids and kinds only: never a name, phone, email, message or campaign.
-- Rollback note: nothing depends on the table outside this change. To undo: drop `record_ad_lead`, then
-- `drop table public.ad_lead_forms;` (ad leads already in the inbox stay there).

create table public.ad_lead_forms (
  id uuid primary key default gen_random_uuid(),
  platform text not null check (platform in ('meta', 'google')),
  form_id text not null check (form_id ~ '^[A-Za-z0-9_.:-]{1,200}$'),
  project_id uuid not null references public.projects (id) on delete cascade,
  label text check (char_length(btrim(label)) between 1 and 120),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ad_lead_forms_platform_form unique (platform, form_id)
);

alter table public.ad_lead_forms enable row level security;
revoke all on table public.ad_lead_forms from anon, authenticated;

-- 1. The admin alone, like the CRM connections.
grant select, delete on table public.ad_lead_forms to authenticated;
grant insert (platform, form_id, project_id, label, active) on table public.ad_lead_forms to authenticated;
grant update (platform, form_id, project_id, label, active) on table public.ad_lead_forms to authenticated;

create policy ad_lead_forms_select_admin on public.ad_lead_forms
  for select to authenticated
  using ((select public.is_super_admin()));

create policy ad_lead_forms_insert_admin on public.ad_lead_forms
  for insert to authenticated
  with check ((select public.is_super_admin()));

create policy ad_lead_forms_update_admin on public.ad_lead_forms
  for update to authenticated
  using ((select public.is_super_admin()))
  with check ((select public.is_super_admin()));

create policy ad_lead_forms_delete_admin on public.ad_lead_forms
  for delete to authenticated
  using ((select public.is_super_admin()));

create index ad_lead_forms_by_project on public.ad_lead_forms (project_id);

create trigger ad_lead_forms_updated_at
  before update on public.ad_lead_forms
  for each row execute function public.touch_updated_at();

-- 6. Each link, change and removal is audited with ids only.
create function public.audit_ad_lead_forms()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.audit_write(
      'ad_lead_form.created', 'ad_lead_form', new.id::text,
      jsonb_build_object('platform', new.platform, 'project_id', new.project_id)
    );
  elsif tg_op = 'DELETE' then
    perform public.audit_write(
      'ad_lead_form.deleted', 'ad_lead_form', old.id::text,
      jsonb_build_object('platform', old.platform, 'project_id', old.project_id)
    );
  else
    perform public.audit_write(
      'ad_lead_form.updated', 'ad_lead_form', new.id::text,
      jsonb_build_object('changed', public.changed_columns(to_jsonb(old), to_jsonb(new)))
    );
  end if;
  return null;
end;
$$;

revoke execute on function public.audit_ad_lead_forms() from public, anon, authenticated;

create trigger ad_lead_forms_audit
  after insert or update or delete on public.ad_lead_forms
  for each row execute function public.audit_ad_lead_forms();

-- 2 to 5. One ad lead from a webhook into the Lead inbox. Returns the new inbox id, or null when the platform had
-- already sent this lead. The server has already turned the phone into digits (91 and ten digits) or left it out.
create function public.record_ad_lead(
  p_platform text,
  p_lead_id text,
  p_form_id text default null,
  p_name text default null,
  p_phone text default null,
  p_email text default null,
  p_message text default null,
  p_campaign text default null,
  p_is_test boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_lead_id text := nullif(btrim(p_lead_id), '');
  clean_form_id text := left(nullif(btrim(p_form_id), ''), 200);
  clean_name text := left(nullif(btrim(p_name), ''), 80);
  clean_phone text := nullif(btrim(p_phone), '');
  clean_email text := nullif(btrim(p_email), '');
  linked_project uuid;
  saved_id uuid;
begin
  if p_platform is null or p_platform not in ('meta', 'google') then
    raise exception 'ad_lead.platform' using errcode = '22023';
  end if;
  if clean_lead_id is null or char_length(clean_lead_id) > 200 then
    raise exception 'ad_lead.lead_id' using errcode = '22023';
  end if;
  -- 5. what does not fit is dropped, not refused.
  if char_length(clean_name) < 2 then
    clean_name := null;
  end if;
  if clean_phone !~ '^[0-9]{6,15}$' then
    clean_phone := null;
  end if;
  if char_length(clean_email) > 254 then
    clean_email := null;
  end if;

  if clean_form_id is not null then
    select form.project_id into linked_project
    from public.ad_lead_forms as form
    where form.platform = p_platform and form.form_id = clean_form_id and form.active;
  end if;

  insert into public.lead_inbox (
    origin, platform_lead_id, platform_form_id, source, campaign, project_id, kind, name, phone, email, message, state
  )
  values (
    p_platform, clean_lead_id, clean_form_id, p_platform || '_ad', left(nullif(btrim(p_campaign), ''), 120),
    linked_project, 'enquiry', clean_name, clean_phone, clean_email, left(nullif(btrim(p_message), ''), 1000),
    case when coalesce(p_is_test, false) then 'test' else 'waiting' end
  )
  on conflict (origin, platform_lead_id) where platform_lead_id is not null do nothing
  returning id into saved_id;

  if saved_id is not null then
    perform public.audit_write(
      'lead_inbox.received', 'lead_inbox', saved_id::text,
      jsonb_build_object(
        'origin', p_platform, 'project_id', linked_project, 'test', coalesce(p_is_test, false)
      )
    );
  end if;
  return saved_id;
end;
$$;

revoke execute on function public.record_ad_lead(text, text, text, text, text, text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.record_ad_lead(text, text, text, text, text, text, text, text, boolean)
  to service_role;

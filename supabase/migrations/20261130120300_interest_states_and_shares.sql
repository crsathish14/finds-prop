-- Buyer interest, part 4 (ADR-226): where each customer stands with each home, and the record of every share.
-- Rules:
-- 1. `interest_states`: one row per customer per home or project, made the first time something is decided for it.
--    It holds the notice's state (when it was last shown, how many times "Not now" was pressed, paused until when),
--    when the customer pressed Call back, and when the admin moved the row to the Closed tab (`closed_at`; Restore
--    clears it). Rows are never deleted by hand (owner, 30 Nov 2026).
-- 2. `interest_shares`: one row per share, the record of who was shared with which builder or agent, when, by which
--    admin, as which kind (call back or interest), the admin's optional note for the builder, and the lead it made.
--    One share per customer per home or project (a unique index), and the audit log keeps an `interest.shared` entry
--    for each (written by the share function, a later migration).
-- 3. Both are server-only, like `interest_actions`: RLS on, no policy, no client grant. The customer, the admin and the
--    server reach them only through functions that check who is asking.
-- Rollback note: nothing else depends on them yet. To undo: drop the functions of the later migrations, then
-- `drop table public.interest_shares, public.interest_states;`, or fix forward.

create table public.interest_states (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  property_id uuid references public.properties (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  notice_shown_at timestamptz,
  not_now_count smallint not null default 0 check (not_now_count between 0 and 100),
  paused_until timestamptz,
  call_back_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint interest_states_one_target check (num_nonnulls(property_id, project_id) = 1)
);

alter table public.interest_states enable row level security;
revoke all on table public.interest_states from anon, authenticated;

create unique index interest_states_home on public.interest_states (user_id, property_id)
  where property_id is not null;
create unique index interest_states_project on public.interest_states (user_id, project_id)
  where project_id is not null;
-- "Has a notice already been shown today" (one a day per customer) and the retention sweep.
create index interest_states_by_shown on public.interest_states (user_id, notice_shown_at desc);
create index interest_states_by_time on public.interest_states (updated_at);
create index interest_states_by_project on public.interest_states (project_id) where project_id is not null;
create index interest_states_by_property on public.interest_states (property_id) where property_id is not null;

create trigger interest_states_updated_at
  before update on public.interest_states
  for each row execute function public.touch_updated_at();

create table public.interest_shares (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  property_id uuid references public.properties (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  builder_id uuid not null references public.builders (id) on delete cascade,
  referral_kind text not null check (referral_kind in ('call_back', 'interest')),
  note text check (char_length(note) <= 500),
  shared_by uuid references auth.users (id) on delete set null,
  project_lead_id uuid references public.project_leads (id) on delete set null,
  enquiry_id uuid references public.enquiries (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint interest_shares_one_target check (num_nonnulls(property_id, project_id) = 1)
);

alter table public.interest_shares enable row level security;
revoke all on table public.interest_shares from anon, authenticated;

-- One send per customer per home or project (owner, 30 Nov 2026).
create unique index interest_shares_home on public.interest_shares (user_id, property_id)
  where property_id is not null;
create unique index interest_shares_project on public.interest_shares (user_id, project_id)
  where project_id is not null;
-- "Shared this week: n of 3" and My enquiries.
create index interest_shares_by_user on public.interest_shares (user_id, created_at desc);
create index interest_shares_by_time on public.interest_shares (created_at);
create index interest_shares_by_builder on public.interest_shares (builder_id);
create index interest_shares_by_project on public.interest_shares (project_id) where project_id is not null;
create index interest_shares_by_property on public.interest_shares (property_id) where property_id is not null;
create index interest_shares_by_lead on public.interest_shares (project_lead_id) where project_lead_id is not null;
create index interest_shares_by_enquiry on public.interest_shares (enquiry_id) where enquiry_id is not null;

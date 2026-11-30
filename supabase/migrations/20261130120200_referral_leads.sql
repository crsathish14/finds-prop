-- Buyer interest, part 3 (ADR-226): the new lead type "Referred by findsprop" (owner-approved words, 30 Nov 2026). When
-- the admin shares a customer, the builder or agent receives a lead of this type, with its kind: a call back (the
-- customer pressed Call back for that home) or interest (the customer turned on the opt-in). Builders and agents
-- never see points.
-- Rules:
-- 1. A project's referral is a `project_leads` row with `kind = 'referral'` and `referral_kind`; a check says the two
--    always go together. It reaches the builder's Leads like any lead of their project (BR-31). The builder reads the
--    new column through a column grant, as they read the others (ADR-225), and still changes only the status.
-- 2. A home's referral (an agent's home) is an `enquiries` row with `referral_kind`, so it reaches the agent with the
--    home's other enquiries. Its `user_id` stays empty: it is not an enquiry the customer sent, so it is never in the
--    customer's own list as one, and it never counts as "enquired directly".
-- 3. Only the admin's share function (a later migration) writes these rows; there is still no client insert.
-- Rollback note: nothing destructive while no referral exists. Fix forward: delete the referral rows, drop the two
-- columns, and restore the kind check to ('enquiry', 'site_visit', 'brochure').

alter table public.project_leads drop constraint project_leads_kind_check;
alter table public.project_leads
  add constraint project_leads_kind_check check (kind in ('enquiry', 'site_visit', 'brochure', 'referral'));

alter table public.project_leads
  add column referral_kind text check (referral_kind in ('call_back', 'interest'));
alter table public.project_leads
  add constraint project_leads_referral check ((kind = 'referral') = (referral_kind is not null));

-- The builder and the admin read it with the lead's other columns (the column grant of ADR-225).
grant select (referral_kind) on table public.project_leads to authenticated;

alter table public.enquiries
  add column referral_kind text check (referral_kind in ('call_back', 'interest'));
-- A referral names no sender account (rule 2).
alter table public.enquiries
  add constraint enquiries_referral_no_sender check (referral_kind is null or user_id is null);

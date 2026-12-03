-- Owner's change request, 3 Dec 2026: a builder or an agent sees the feedback they sent and whether the super admin has
-- reviewed it. This replaces ADR-165's "the sender cannot read their own message" (the ADR is amended).
-- The table keeps no grants and no policies; this one function returns the caller's own messages only. The sender is
-- the signed-in active builder, never a value the caller names, so nobody can read another builder's messages.
-- Who reviewed it is not returned, only when.
-- Rollback note: nothing here is destructive (one new function). Fix forward with a new migration.

-- The caller's newest 20 messages, newest first. No rows for anyone who is not an active builder or agent.
create function public.my_builder_feedback()
returns table (
  id uuid,
  message text,
  created_at timestamptz,
  reviewed_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select feedback.id, feedback.message, feedback.created_at, feedback.reviewed_at
  from public.builder_feedback as feedback
  where feedback.builder_id = (select public.current_builder_id())
  order by feedback.created_at desc, feedback.id desc
  limit 20
$$;

revoke execute on function public.my_builder_feedback() from public, anon, authenticated;
grant execute on function public.my_builder_feedback() to authenticated, service_role;

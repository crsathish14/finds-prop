-- Rollback for 20261129100000_ai_chat_measures.sql (AI upgrade piece E). Reviewed, never run automatically: a person
-- runs it by hand, after going back to an app that does not write the chat id, topic, failed searches or chat leads.
-- The measures recorded so far are lost.

drop function if exists public.admin_ai_chat_measures();
drop table if exists public.ai_chat_leads;
alter table public.ai_usage_events
  drop column if exists no_match,
  drop column if exists topic,
  drop column if exists chat_id;

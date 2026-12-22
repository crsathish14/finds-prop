-- Rollback for 20261222170000_builder_ai_chat.sql (ADR-259). Reviewed, never run automatically: a person runs it, by
-- hand, after the app no longer calls any of these functions (the chat, the report button and the two admin screens).
-- It DELETES every saved problem report and every per-builder block: the reports are kept 30 days at most, and a block
-- is one row per builder, so copy them out first if they are still wanted. `ai_usage_events` is not touched.

select cron.unschedule('ai-problem-purge');

drop function public.admin_builder_ai_usage(integer);
drop function public.admin_set_builder_ai_block(uuid, boolean);
drop function public.my_ai_blocked();
drop table public.builder_ai_blocks;

drop function public.purge_ai_problem_reports();
drop function public.admin_delete_ai_problem(uuid);
drop function public.admin_review_ai_problem(uuid, text, boolean);
drop function public.admin_ai_problem_reports(boolean);
drop function public.delete_my_ai_problem_reports();
drop function public.report_ai_problem(uuid, uuid, jsonb, jsonb);
drop table public.builder_ai_problem_reports;

drop function public.mask_contact_text(text);

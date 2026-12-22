-- S8-T04 authorization verification, part 1: who may run each public function (ADR-125).
-- Tests: DB-PRIV-function-catalogue.
-- Every function in the public schema is either open to visitors (a short list of read-only helpers and the search),
-- open to signed-in people (the helpers the policies call and the functions the portals use, each of which checks the
-- caller itself), or for the server only (the service role and the database's own jobs). The lists below are that
-- decision written down: a new function that is not in them, or a changed grant, fails here until it is looked at.
-- Event-trigger functions (the hosted project's own `rls_auto_enable`, which is not in the migrations) are left out:
-- PostgreSQL refuses to run them as ordinary functions.
begin;
select plan(5);

create function pg_temp.who_runs(role_name text) returns text
language sql
as $$
  select coalesce(string_agg(distinct proc.proname::text, ', ' order by proc.proname::text), '')
  from pg_proc as proc
  where proc.pronamespace = 'public'::regnamespace
    and proc.prokind = 'f'
    and proc.prorettype <> 'event_trigger'::regtype
    and has_function_privilege(role_name, proc.oid, 'execute')
$$;

select is(
  pg_temp.who_runs('anon'),
  'agent_listings, blog_body_text, builder_listings, city_key, explore_builder, explore_floors, home_developers, home_projects, home_properties, listed_cities, listing_is_public, listing_label, project_is_live, '
  || 'public_agents, public_builders, public_project, public_project_form, public_property, search_blog_posts, '
  || 'search_faqs, search_job_postings, sitemap_entries',
  'visitors can run only the public read helpers and the searches'
);

select is(
  pg_temp.who_runs('authenticated'),
  'admin_ai_assistant_overview, admin_ai_chat_measures, admin_ai_problem_reports, admin_builder_ai_usage, admin_builder_overview, admin_builders, admin_buyer_interest, '
  || 'admin_close_interest, admin_crm_integrations, admin_delete_ai_problem, admin_discard_inbox_lead, admin_feedback_counts, admin_feedback_list, admin_forms, '
  || 'admin_inbox_duplicates, admin_listing_counts, admin_listing_localities, admin_listing_queue, admin_overview, admin_places_usage, admin_project_elevation, '
  || 'admin_project_overview, admin_projects, admin_properties, admin_rera_follow_ups, admin_review_ai_problem, admin_save_inbox_lead, admin_send_inbox_lead, '
  || 'admin_set_builder_ai_block, admin_set_feedback_reviewed, admin_set_project_elevation, admin_share_interest, admin_sponsor_report, admin_undo_project_elevation, '
  || 'adopt_verified_email_as_contact, agent_contact, agent_listings, answer_interest_notice, assert_open_listing_room, assert_project_draft_room, blog_block_is_valid, '
  || 'blog_body_is_valid, blog_body_text, blog_read_minutes, blog_search_text, blog_tags_are_valid, builder_contact, builder_insights, builder_listings, '
  || 'buyer_match_emails_answer, buyer_match_emails_no_email_shown, buyer_memory_answer, buyer_memory_forget, buyer_memory_learn, city_key, close_listing, current_builder_id, '
  || 'delete_my_ai_problem_reports, explore_builder, explore_city, explore_floors, has_role, has_verified_email, has_verified_phone, home_developers, home_projects, '
  || 'home_properties, is_reserved_admin_email, is_super_admin, json_compact_bytes, listed_cities, listing_is_editable, listing_is_public, listing_label, '
  || 'live_builder_projects, live_locality_names, live_project_list, moderate_listing, moderate_project, my_ai_blocked, my_builder, my_builder_feedback, my_interest_shares, '
  || 'my_project_leads, my_projects, my_properties, next_interest_notice, owns_property, project_form_gaps, project_is_live, project_is_mine, public_agents, public_builders, '
  || 'public_project, public_project_form, public_property, reorder_faqs, report_ai_problem, review_rera_number, save_builder_research_links, save_crm_integration, '
  || 'save_project_price_trends, search_blog_posts, search_faqs, search_job_postings, search_properties, set_builder_contact, set_contact_email, set_listing_location, '
  || 'sitemap_entries, storage_ai_upload_path_ok, storage_builder_logo_path_ok, storage_listing_path_ok, storage_project_path_ok, submit_builder_feedback, submit_listing, '
  || 'submit_project',
  'signed-in people can run the visitors'' list and the helpers and portal functions that check the caller themselves'
);

select is(
  (select coalesce(string_agg(proc.proname::text, ', ' order by proc.proname::text), '')
   from pg_proc as proc
   where proc.pronamespace = 'public'::regnamespace
     and proc.prorettype = 'trigger'::regtype
     and (has_function_privilege('anon', proc.oid, 'execute')
          or has_function_privilege('authenticated', proc.oid, 'execute'))),
  '',
  'no trigger function can be run by a visitor or a signed-in person'
);

select is(
  (select coalesce(string_agg(proc.proname::text, ', ' order by proc.proname::text), '')
   from pg_proc as proc
   where proc.pronamespace = 'public'::regnamespace
     and proc.prokind = 'f'
     and proc.proname in (
       'run_retention', 'audit_record', 'audit_write', 'rate_limit_hit', 'record_form_submission',
       'submit_enquiry', 'submit_project_lead', 'track_project_event', 'record_crm_delivery',
       'claim_crm_deliveries', 'finalize_listing_media', 'orphan_listing_photos', 'arm_crm_retry',
       'disarm_crm_retry', 'arm_media_sweep', 'disarm_media_sweep', 'record_places_call', 'orphan_blog_files',
       'guest_search_properties', 'poster_mail_address', 'apply_featured_dates',
       'record_builder_research_read', 'record_interest', 'record_ad_lead', 'match_email_recipients',
       'match_emails_sent', 'match_emails_stop', 'arm_match_emails', 'disarm_match_emails',
       'delete_stale_project_drafts'
     )
     and not has_function_privilege('service_role', proc.oid, 'execute')),
  '',
  'the server-only functions can be run by the service role'
);

select is(
  (select coalesce(string_agg(proc.proname::text, ', ' order by proc.proname::text), '')
   from pg_proc as proc
   where proc.pronamespace = 'public'::regnamespace
     and proc.prokind = 'f'
     and proc.proname in (
       'run_retention', 'audit_record', 'audit_write', 'rate_limit_hit', 'record_form_submission',
       'submit_enquiry', 'submit_project_lead', 'track_project_event', 'record_crm_delivery',
       'claim_crm_deliveries', 'finalize_listing_media', 'orphan_listing_photos', 'arm_crm_retry',
       'disarm_crm_retry', 'arm_media_sweep', 'disarm_media_sweep', 'record_places_call', 'orphan_blog_files',
       'guest_search_properties', 'poster_mail_address', 'apply_featured_dates',
       'record_builder_research_read', 'record_interest', 'record_ad_lead', 'match_email_recipients',
       'match_emails_sent', 'match_emails_stop', 'arm_match_emails', 'disarm_match_emails',
       'delete_stale_project_drafts'
     )
     and (has_function_privilege('anon', proc.oid, 'execute')
          or has_function_privilege('authenticated', proc.oid, 'execute'))),
  '',
  'and by nobody who holds a visitor''s or a signed-in person''s role'
);

select * from finish();
rollback;

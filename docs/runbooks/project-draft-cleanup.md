# Deleting builder drafts nobody touched for 3 months

A builder keeps a project as a draft while they fill it in (ADR-252). A draft untouched for 3 months is deleted by `public.delete_stale_project_drafts()` (owner decision, 19 Dec 2026). Nothing deletes a draft until the job below is armed: the function exists in every environment after the migration, but the job is armed by hand, once per environment (dev first, then production when the release has reached it). Nothing breaks if it is not armed; old drafts just stay.

What it deletes: projects whose state is `draft` and whose `updated_at` is more than 3 months old, and that have no lead. It never touches a pending, approved or rejected project. Each deleted draft is in the audit log (`project.deleted`, with `"moderation": "draft"`).

What it does not delete: the picture, floor plan and brochure **files** of a deleted draft in the `project-media` bucket. SQL cannot delete files, and the hourly media sweep (`docs/runbooks/media-sweep.md`) does not cover that bucket yet, so those files stay until it does. They have no row pointing at them and cannot be reached from any page.

## Arm it (once per environment, the owner)

Run in the project's **SQL Editor** (dev first). It needs no address and no token: the job runs inside the database.

1. See what it would delete right now (nothing is deleted by this):

   ```sql
   select id, slug, builder_id, updated_at
   from public.projects
   where moderation = 'draft' and updated_at < now() - interval '3 months'
   order by updated_at;
   ```

2. Start the job. It runs every night at 03:15 India time (21:45 UTC), after the retention job (`docs/runbooks/retention.md`). Arming again under the same name replaces the job, so it is safe to repeat:

   ```sql
   select cron.schedule('project-draft-cleanup', '45 21 * * *', 'select public.delete_stale_project_drafts()');
   ```

## Check it

- The job exists and is on: `select jobname, schedule, active from cron.job where jobname = 'project-draft-cleanup';`
- It ran: `select status, return_message, start_time from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'project-draft-cleanup') order by start_time desc limit 5;`. A `succeeded` line each night is what you want.
- What it deleted: `select at, entity_id, diff from public.audit_log where action = 'project.deleted' and diff ->> 'moderation' = 'draft' order by at desc limit 20;`.

## Run it now

`select public.delete_stale_project_drafts();` in the SQL Editor. It answers with how many drafts it deleted. The rows cannot be brought back.

## Stop it

```sql
select cron.unschedule('project-draft-cleanup');
```

## Change the number of drafts a builder may keep, or the 3 months

- The number of open drafts per builder is the setting `projects.max_drafts` (2). Change it in the SQL Editor: `update public.app_config set value = '3' where key = 'projects.max_drafts';`. It takes effect at once for new drafts; a builder who already holds more keeps them.
- The 3 months is a constant at the top of the function. To change it, write a new migration that replaces the function (`create or replace function`, same grants), add a line to ADR-252, and let it go through the normal change. Never edit the migration that exists.

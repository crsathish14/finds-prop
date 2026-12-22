-- Rollback for 20261222150000_builder_ai_uploads.sql (ADR-258). Reviewed, never run automatically: a person runs it,
-- by hand, after the app no longer sends a brochure to the AI fill-in. No row of ours is touched. Files still in the
-- bucket are temporary and at most a day old (the sweep removes them); empty the bucket first with the dashboard or
-- the storage API, because SQL cannot delete the files themselves and a bucket with files cannot be dropped.

drop function public.orphan_ai_upload_files(integer, integer);
drop policy builder_ai_uploads_delete on storage.objects;
drop policy builder_ai_uploads_select on storage.objects;
drop policy builder_ai_uploads_insert on storage.objects;
drop function public.storage_ai_upload_path_ok(text);
delete from storage.buckets where id = 'builder-ai-uploads';

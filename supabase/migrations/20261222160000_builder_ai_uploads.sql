-- Builder posting, PR 8 (ADR-258): the temporary upload folder for a brochure PDF that the AI fill-in reads.
--
-- A server action cannot carry a 10 MB file (Vercel limits a request body), so the browser sends the PDF to a private
-- bucket of its own, tells the server the path, and the server reads it, passes it to the model and deletes it at once.
--
--   1. A new private bucket `builder-ai-uploads`: PDF only, 10 MB. Nobody can list it or link to it from outside.
--   2. A file lives at `<user id>/<file id>.pdf`. A builder or the super admin may write, read and delete only inside
--      their own folder. There is no update policy (a file is written once) and no policy for anyone else, not even
--      the super admin on another person's folder.
--   3. `orphan_ai_upload_files()` lists files older than a day for the hourly media sweep, which removes them through
--      the storage service (a failed call or a closed tab leaves a file behind; the server removes it in the normal
--      case). The system only.
-- Rollback note: supabase/rollbacks/20261222160000.sql (reviewed, never run automatically). No row of ours is changed.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('builder-ai-uploads', 'builder-ai-uploads', false, 10485760, array['application/pdf'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- The path is `<own user id>/<file id>.pdf`, and the person is a builder or the super admin. Anything else is refused.
create function public.storage_ai_upload_path_ok(object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  parts constant text[] := string_to_array(object_name, '/');
begin
  if coalesce(array_length(parts, 1), 0) <> 2 then
    return false;
  end if;
  if parts[1] is distinct from (select auth.uid())::text then
    return false;
  end if;
  if parts[2] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf$' then
    return false;
  end if;
  return (select public.current_builder_id()) is not null or (select public.is_super_admin());
end;
$$;

revoke execute on function public.storage_ai_upload_path_ok(text) from public, anon, authenticated;
grant execute on function public.storage_ai_upload_path_ok(text) to authenticated, service_role;

create policy builder_ai_uploads_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'builder-ai-uploads' and (select public.storage_ai_upload_path_ok(name)));

create policy builder_ai_uploads_select on storage.objects
  for select to authenticated
  using (bucket_id = 'builder-ai-uploads' and (select public.storage_ai_upload_path_ok(name)));

create policy builder_ai_uploads_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'builder-ai-uploads' and (select public.storage_ai_upload_path_ok(name)));

-- Files left behind, old enough to be sure nobody is still using them. The sweep passes 24 hours.
create function public.orphan_ai_upload_files(
  p_older_than_hours integer default 24,
  p_limit integer default 500
)
returns table (name text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'builder-ai-uploads'
    and o.created_at < now() - make_interval(hours => greatest(p_older_than_hours, 0))
  order by o.created_at, o.name
  limit least(greatest(p_limit, 0), 1000)
$$;

revoke execute on function public.orphan_ai_upload_files(integer, integer) from public, anon, authenticated;
grant execute on function public.orphan_ai_upload_files(integer, integer) to service_role;

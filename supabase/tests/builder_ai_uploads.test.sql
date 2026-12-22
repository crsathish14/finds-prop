-- Builder posting, PR 8 (ADR-258): the temporary upload folder for a brochure the AI fill-in reads.
-- Tests: DB-STO-ai-uploads-bucket, DB-STO-ai-uploads-policies, DB-FN-orphan_ai_upload_files, DB-PRIV-ai-uploads.
begin;
select plan(17);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-0000000000b1', 'builder1@example.test', now()),
  ('00000000-0000-4000-8000-0000000000b2', 'builder2@example.test', now()),
  ('00000000-0000-4000-8000-0000000000c1', 'customer1@example.test', now()),
  ('00000000-0000-4000-8000-0000000000ad', 'support@drizzlemarketings.com', now());
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-0000000000b1', 'builder'),
  ('00000000-0000-4000-8000-0000000000b2', 'builder');
insert into public.builders (id, user_id, email, name) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-8000-0000000000b1', 'builder1@example.test', 'Kadal Homes'),
  ('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-8000-0000000000b2', 'builder2@example.test', 'Nila Habitats');

-- The Storage API sets this switch for its own deletes and still applies our delete policy; the test sets it the same way.
select set_config('storage.allow_delete_query', 'true', true);

-- DB-STO-ai-uploads-bucket
select is(
  (select public from storage.buckets where id = 'builder-ai-uploads'),
  false,
  'the temporary upload bucket is private'
);
select is(
  (select file_size_limit from storage.buckets where id = 'builder-ai-uploads'),
  10485760::bigint,
  'a brochure upload is limited to 10 MB'
);
select is(
  (select allowed_mime_types from storage.buckets where id = 'builder-ai-uploads'),
  array['application/pdf'],
  'and accepts a PDF only'
);

-- DB-STO-ai-uploads-policies
set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);
select lives_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('builder-ai-uploads', '00000000-0000-4000-8000-0000000000b1/00000000-0000-4000-9000-000000000001.pdf')$$,
  'a builder can upload into their own folder'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('builder-ai-uploads', '00000000-0000-4000-8000-0000000000b2/00000000-0000-4000-9000-000000000002.pdf')$$,
  '42501', null, 'a builder cannot upload into another person''s folder'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('builder-ai-uploads', '00000000-0000-4000-8000-0000000000b1/brochure.pdf')$$,
  '42501', null, 'the file name must be an id and end in .pdf'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('builder-ai-uploads', '00000000-0000-4000-8000-0000000000b1/more/00000000-0000-4000-9000-000000000003.pdf')$$,
  '42501', null, 'no deeper folders'
);
select is(
  (select count(*) from storage.objects where bucket_id = 'builder-ai-uploads')::int,
  1,
  'a builder reads only their own files'
);

select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b2", "role": "authenticated"}', true);
select is(
  (select count(*) from storage.objects where bucket_id = 'builder-ai-uploads')::int,
  0,
  'another builder does not see it'
);
select lives_ok(
  $$delete from storage.objects
    where bucket_id = 'builder-ai-uploads' and name like '00000000-0000-4000-8000-0000000000b1/%'$$,
  'deleting another person''s file is accepted but matches nothing'
);

select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000ad", "role": "authenticated"}', true);
select is(
  (select count(*) from storage.objects where bucket_id = 'builder-ai-uploads')::int,
  0,
  'not even the super admin reads a builder''s temporary file'
);
select lives_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('builder-ai-uploads', '00000000-0000-4000-8000-0000000000ad/00000000-0000-4000-9000-000000000004.pdf')$$,
  'the super admin can upload into their own folder (to fill a builder''s project for them)'
);

select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000c1", "role": "authenticated"}', true);
select throws_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('builder-ai-uploads', '00000000-0000-4000-8000-0000000000c1/00000000-0000-4000-9000-000000000005.pdf')$$,
  '42501', null, 'a customer cannot upload'
);

select set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000b1", "role": "authenticated"}', true);
delete from storage.objects
  where bucket_id = 'builder-ai-uploads' and name = '00000000-0000-4000-8000-0000000000b1/00000000-0000-4000-9000-000000000001.pdf';
select is(
  (select count(*) from storage.objects where bucket_id = 'builder-ai-uploads')::int,
  0,
  'a builder can delete their own file'
);
reset role;

-- DB-FN-orphan_ai_upload_files
insert into storage.objects (bucket_id, name, created_at) values
  ('builder-ai-uploads', '00000000-0000-4000-8000-0000000000b1/00000000-0000-4000-9000-000000000006.pdf', now() - interval '2 days'),
  ('builder-ai-uploads', '00000000-0000-4000-8000-0000000000b1/00000000-0000-4000-9000-000000000007.pdf', now() - interval '1 minute'),
  ('project-media', '00000000-0000-4000-c000-000000000009/other.webp', now() - interval '2 days');
select is(
  (select array_agg(name order by name) from public.orphan_ai_upload_files()),
  array['00000000-0000-4000-8000-0000000000b1/00000000-0000-4000-9000-000000000006.pdf'],
  'only an upload more than a day old is listed, and only from this bucket'
);
select is(
  (select count(*) from public.orphan_ai_upload_files(0, 1))::int,
  1,
  'the limit is kept'
);

-- DB-PRIV-ai-uploads
select ok(
  not has_function_privilege('anon', 'public.orphan_ai_upload_files(integer,integer)', 'execute')
    and not has_function_privilege('authenticated', 'public.orphan_ai_upload_files(integer,integer)', 'execute')
    and has_function_privilege('service_role', 'public.orphan_ai_upload_files(integer,integer)', 'execute'),
  'only the server may list the files for the sweep'
);

select * from finish();
rollback;

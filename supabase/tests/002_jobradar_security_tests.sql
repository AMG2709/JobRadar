-- JobRadar | Stage 1 security regression tests.
-- Run AFTER 001_jobradar_schema.sql, in a new Supabase SQL Editor query.
-- All test fixtures, including synthetic users, are rolled back. Never use
-- real CVs here. On failure stop and report the exact error (no credentials).
begin;

-- Two totally fictional, transactional fixtures exercise the same membership
-- and ownership rules as Ahmed and Fatma without modifying their real accounts.
insert into jobradar_private.allowlist(email,display_name) values
 ('jobradar-test-a@example.invalid','Security Test A'),
 ('jobradar-test-b@example.invalid','Security Test B');
insert into auth.users(id,email,email_confirmed_at,aud,role,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values
 ('a1111111-1111-4111-8111-111111111111','jobradar-test-a@example.invalid',now(),'authenticated','authenticated','{"provider":"email","providers":["email"]}','{}',now(),now()),
 ('b2222222-2222-4222-8222-222222222222','jobradar-test-b@example.invalid',now(),'authenticated','authenticated','{"provider":"email","providers":["email"]}','{}',now(),now());

do $$
begin
  if (select count(*) from jobradar_private.allowlist where email in ('ahmeddmostafa.2709@gmail.com','fatmagoda111999@gmail.com') and enabled) <> 2 then
    raise exception 'FAIL: intended allowlist entries missing';
  end if;
  if exists (select 1 from jobradar_private.allowlist where email not in ('ahmeddmostafa.2709@gmail.com','fatmagoda111999@gmail.com','jobradar-test-a@example.invalid','jobradar-test-b@example.invalid') and enabled) then
    raise exception 'FAIL: unexpected allowlist entry';
  end if;
  begin
    insert into auth.users(id,email,aud,role) values('c3333333-3333-4333-8333-333333333333','outsider@example.invalid','authenticated','authenticated');
    raise exception 'FAIL: external signup accepted';
  exception when insufficient_privilege then null; end;
  begin
    update auth.users set email='changed@example.invalid' where id='a1111111-1111-4111-8111-111111111111';
    raise exception 'FAIL: account email change accepted';
  exception when insufficient_privilege then null; end;
  if (public.jobradar_before_user_created('{"user":{"email":"outsider@example.invalid"}}'::jsonb)->'error'->>'http_code') is distinct from '403' then
    raise exception 'FAIL: Auth signup hook allows outsider';
  end if;
  raise notice 'PASS: allowlist, unauthorized creation, email change and Auth hook';
end;
$$;

-- Check explicit grants and RLS on every JobRadar-owned table.
do $$
declare t text;
begin
  foreach t in array array['members','preferences','cv_documents','cv_reviews','jobs','job_analyses','job_fit_badges','application_statuses','application_events','job_notes','application_kits','chat_threads','chat_messages','pending_actions','suggested_jobs','ai_requests'] loop
    if not exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=t and c.relrowsecurity) then raise exception 'FAIL: missing RLS for %',t; end if;
    if not has_table_privilege('authenticated',format('public.%I',t),'SELECT') then raise exception 'FAIL: missing authenticated SELECT for %',t; end if;
    if has_table_privilege('anon',format('public.%I',t),'SELECT,INSERT,UPDATE,DELETE') then raise exception 'FAIL: anonymous grants for %',t; end if;
  end loop;
  foreach t in array array['allowlist','ai_limits','ai_counters'] loop
    if not exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='jobradar_private' and c.relname=t and c.relrowsecurity) then raise exception 'FAIL: missing private RLS for %',t; end if;
    if has_table_privilege('authenticated',format('jobradar_private.%I',t),'SELECT,INSERT,UPDATE,DELETE') then raise exception 'FAIL: raw access to %',t; end if;
  end loop;
  if has_table_privilege('authenticated','public.jobs','DELETE') then raise exception 'FAIL: shared job deletion granted'; end if;
  if has_table_privilege('authenticated','public.pending_actions','UPDATE') or has_table_privilege('authenticated','public.ai_requests','INSERT') or has_table_privilege('authenticated','public.application_events','INSERT') then raise exception 'FAIL: server-only record can be modified by user'; end if;
  if has_function_privilege('anon','public.consume_ai_quota()','EXECUTE') then raise exception 'FAIL: anonymous AI quota access'; end if;
  if not exists(select 1 from storage.buckets where id='jobradar-cvs' and not public and file_size_limit=5242880 and allowed_mime_types=array['application/pdf']::text[]) then raise exception 'FAIL: storage bucket configuration'; end if;
  if (select count(*) from pg_policies where schemaname='storage' and tablename='objects' and policyname in ('jobradar_cv_boundary','jobradar_cv_read','jobradar_cv_upload','jobradar_cv_delete','jobradar_cv_no_overwrite')) <> 5 then raise exception 'FAIL: storage policies not installed'; end if;
  if has_column_privilege('authenticated','public.cv_documents','extracted_text','UPDATE') or has_column_privilege('authenticated','public.cv_documents','upload_state','INSERT') then raise exception 'FAIL: client can forge CV extraction'; end if;
  raise notice 'PASS: RLS, least-privilege grants, private storage configuration';
end;
$$;

-- Actor A authenticated JWT (claims set only inside this trusted SQL test).
set local role authenticated;
select set_config('request.jwt.claim.sub','a1111111-1111-4111-8111-111111111111',true);
select set_config('request.jwt.claims','{"sub":"a1111111-1111-4111-8111-111111111111","role":"authenticated","email":"jobradar-test-a@example.invalid"}',true);

insert into public.preferences(signature) values('TEST A SIGNATURE');
insert into public.cv_documents(id,label,original_filename,byte_size) values
 ('a1111111-1111-4111-8111-111111111112','A Test CV','fixture.pdf',100);
reset role;
-- Simulate the trusted extraction route after it has verified file bytes.
update public.cv_documents set upload_state='ready',extracted_text='A confidential test line',sha256=repeat('a',64) where id='a1111111-1111-4111-8111-111111111112';
set local role authenticated;
insert into public.jobs(id,title,company,country,source_type,posting_text,contact_email,content_hash) values
 ('a1111111-1111-4111-8111-111111111113','Test Job','Test Telecom','Egypt','text','Test RAN posting; contact jobs@example.invalid','jobs@example.invalid',repeat('b',64));
insert into public.application_statuses(job_id,status) values('a1111111-1111-4111-8111-111111111113','applied');
insert into public.job_notes(job_id,body) values('a1111111-1111-4111-8111-111111111113','A private note');
insert into public.job_fit_badges(job_id,recommended) values('a1111111-1111-4111-8111-111111111113',true);
insert into public.job_analyses(id,job_id,best_cv_id,input_hash,model,verdict,fit_score,reason) values
 ('a1111111-1111-4111-8111-111111111114','a1111111-1111-4111-8111-111111111113','a1111111-1111-4111-8111-111111111112',repeat('c',64),'fixture','apply',8,'A private analysis');
insert into public.cv_reviews(cv_id,input_hash,model,score) values('a1111111-1111-4111-8111-111111111112',repeat('d',64),'fixture',8);
insert into public.application_kits(job_id,analysis_id,input_hash,model,email_subject,email_body) values
 ('a1111111-1111-4111-8111-111111111113','a1111111-1111-4111-8111-111111111114',repeat('e',64),'fixture','Test subject','A private draft');
insert into public.chat_threads(id,title) values('a1111111-1111-4111-8111-111111111115','A conversation');
insert into public.chat_messages(thread_id,role,content) values('a1111111-1111-4111-8111-111111111115','user','A private message');
insert into public.suggested_jobs(title,company,url,why_fit,score) values('Test suggestion','Test Telecom','https://example.invalid/jobs/fixture','A private suggestion',8);
reset role;
insert into public.pending_actions(owner_id,thread_id,action,arguments) values('a1111111-1111-4111-8111-111111111111','a1111111-1111-4111-8111-111111111115','update_preferences','{}');
insert into public.ai_requests(owner_id,operation,deduplication_key) values('a1111111-1111-4111-8111-111111111111','chat','fixture');
set local role authenticated;

do $$
begin
  if not jobradar_private.is_member() then raise exception 'FAIL: allowed actor A denied'; end if;
  if (select count(*) from public.cv_documents where id='a1111111-1111-4111-8111-111111111112')<>1 then raise exception 'FAIL: owner cannot read CV'; end if;
  if not exists (select 1 from public.application_events where job_id='a1111111-1111-4111-8111-111111111113' and new_status='applied' and new_applied_at is not null) then raise exception 'FAIL: initial tracking event'; end if;
  update public.application_statuses set status='interview' where job_id='a1111111-1111-4111-8111-111111111113';
  if not exists (select 1 from public.application_events where job_id='a1111111-1111-4111-8111-111111111113' and previous_status='applied' and new_status='interview' and previous_applied_at=new_applied_at) then raise exception 'FAIL: tracking preserves date/history'; end if;
  begin
    insert into public.jobs(title,company,source_type,posting_text,contact_email,content_hash) values('Fake','Fake','text','No contact','guessed@example.invalid',repeat('f',64));
    raise exception 'FAIL: fabricated contact accepted';
  exception when check_violation then null; end;
  -- Storage-path ownership is derived from immutable row identity.
  if (select storage_path from public.cv_documents where id='a1111111-1111-4111-8111-111111111112') is distinct from 'a1111111-1111-4111-8111-111111111111/a1111111-1111-4111-8111-111111111112.pdf' then raise exception 'FAIL: CV path'; end if;
  raise notice 'PASS: owner access, tracking dates/history, contact evidence, CV path';
end;
$$;

-- Actor B: must see only A's shared job, status and public badge.
select set_config('request.jwt.claim.sub','b2222222-2222-4222-8222-222222222222',true);
select set_config('request.jwt.claims','{"sub":"b2222222-2222-4222-8222-222222222222","role":"authenticated","email":"jobradar-test-b@example.invalid"}',true);

do $$
declare t text; leaked boolean; affected integer;
begin
  if not jobradar_private.is_member() then raise exception 'FAIL: allowed actor B denied'; end if;
  foreach t in array array['preferences','cv_documents','cv_reviews','job_analyses','job_notes','application_kits','chat_threads','chat_messages','application_events','pending_actions','ai_requests','suggested_jobs'] loop
    execute format('select exists(select 1 from public.%I where owner_id=$1)',t) into leaked using 'a1111111-1111-4111-8111-111111111111'::uuid;
    if leaked then raise exception 'FAIL: cross-user read on %',t; end if;
  end loop;
  if not exists(select 1 from public.jobs where id='a1111111-1111-4111-8111-111111111113') then raise exception 'FAIL: shared job not visible'; end if;
  if not exists(select 1 from public.application_statuses where owner_id='a1111111-1111-4111-8111-111111111111' and job_id='a1111111-1111-4111-8111-111111111113' and status='interview') then raise exception 'FAIL: shared status not visible'; end if;
  if not exists(select 1 from public.job_fit_badges where owner_id='a1111111-1111-4111-8111-111111111111' and job_id='a1111111-1111-4111-8111-111111111113' and recommended) then raise exception 'FAIL: shared badge missing'; end if;
  update public.cv_documents set label='Unauthorized' where id='a1111111-1111-4111-8111-111111111112';
  get diagnostics affected=row_count;
  if affected<>0 then raise exception 'FAIL: modified another CV'; end if;
  update public.application_statuses set status='rejected' where owner_id='a1111111-1111-4111-8111-111111111111' and job_id='a1111111-1111-4111-8111-111111111113';
  get diagnostics affected=row_count;
  if affected<>0 then raise exception 'FAIL: modified another status'; end if;
  update public.jobs set title='Unauthorized' where id='a1111111-1111-4111-8111-111111111113';
  get diagnostics affected=row_count;
  if affected<>0 then raise exception 'FAIL: modified another created job'; end if;
  begin
    insert into public.job_notes(owner_id,job_id,body) values('a1111111-1111-4111-8111-111111111111','a1111111-1111-4111-8111-111111111113','Unauthorized');
    raise exception 'FAIL: forged owner ID';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.chat_messages(thread_id,role,content) values('a1111111-1111-4111-8111-111111111115','user','Unauthorized');
    raise exception 'FAIL: attached message to another user thread';
  exception when foreign_key_violation then null; end;
  begin
    insert into public.job_analyses(job_id,best_cv_id,input_hash,model,verdict,fit_score,reason) values('a1111111-1111-4111-8111-111111111113','a1111111-1111-4111-8111-111111111112',repeat('1',64),'fixture','apply',8,'Unauthorized');
    raise exception 'FAIL: attached another user CV to own analysis';
  exception when foreign_key_violation then null; end;
  insert into public.application_statuses(job_id,status) values('a1111111-1111-4111-8111-111111111113','saved');
  update public.application_statuses set status='applied' where owner_id=auth.uid() and job_id='a1111111-1111-4111-8111-111111111113';
  if not exists(select 1 from public.application_statuses where owner_id=auth.uid() and job_id='a1111111-1111-4111-8111-111111111113' and applied_at is not null) then raise exception 'FAIL: own application update'; end if;
  update public.application_statuses set status='saved' where owner_id=auth.uid() and job_id='a1111111-1111-4111-8111-111111111113';
  if not exists(select 1 from public.application_statuses where owner_id=auth.uid() and job_id='a1111111-1111-4111-8111-111111111113' and applied_at is null) then raise exception 'FAIL: own application undo'; end if;
  raise notice 'PASS: private row isolation, foreign-key isolation, shared read, own-only writes, undo';
end;
$$;

-- A forged/stale email claim cannot grant access to an unbound UUID.
select set_config('request.jwt.claim.sub','c3333333-3333-4333-8333-333333333333',true);
select set_config('request.jwt.claims','{"sub":"c3333333-3333-4333-8333-333333333333","role":"authenticated","email":"jobradar-test-a@example.invalid"}',true);
do $$
begin
  if jobradar_private.is_member() or exists(select 1 from public.jobs) or exists(select 1 from public.members) then raise exception 'FAIL: nonmember sees data'; end if;
  begin perform public.consume_ai_quota(); raise exception 'FAIL: nonmember used AI quota'; exception when insufficient_privilege then null; end;
  raise notice 'PASS: nonmember and spoofed email claim denied';
end;
$$;

-- A revoked account with an otherwise valid JWT loses DB access immediately.
reset role;
update jobradar_private.allowlist set enabled=false where email='jobradar-test-a@example.invalid';
set local role authenticated;
select set_config('request.jwt.claim.sub','a1111111-1111-4111-8111-111111111111',true);
select set_config('request.jwt.claims','{"sub":"a1111111-1111-4111-8111-111111111111","role":"authenticated","email":"jobradar-test-a@example.invalid"}',true);
do $$
begin
  if jobradar_private.is_member() or exists(select 1 from public.jobs) or exists(select 1 from public.cv_documents) then raise exception 'FAIL: revoked user retains data access'; end if;
  raise notice 'PASS: live allowlist revocation';
end;
$$;

-- Test quota under a fresh transactional one-request limit, with no lasting
-- quota consumption or changes to production settings/counters.
reset role;
update jobradar_private.allowlist set enabled=true where email='jobradar-test-a@example.invalid';
update jobradar_private.ai_limits set per_user_minute=1,per_user_day=1,project_minute=1,project_day=1;
delete from jobradar_private.ai_counters;
set local role authenticated;
do $$
begin
  if (public.consume_ai_quota()->>'allowed') is distinct from 'true' then raise exception 'FAIL: first quota request denied'; end if;
  if (public.consume_ai_quota()->>'allowed') is distinct from 'false' then raise exception 'FAIL: second quota request not blocked'; end if;
  raise notice 'PASS: persistent quota enforcement';
end;
$$;

-- No anonymous access even if a forged email were present in metadata.
reset role;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
select set_config('request.jwt.claims','{"role":"anon"}',true);
do $$
begin
  if jobradar_private.is_member() then raise exception 'FAIL: anonymous membership'; end if;
  begin perform 1 from public.jobs; raise exception 'FAIL: anonymous direct table grant'; exception when insufficient_privilege then null; end;
  raise notice 'PASS: anonymous access denied';
end;
$$;

reset role;
select 'ALL JOBRADAR DATABASE SECURITY TESTS PASSED. Test data will be rolled back.' as result;
rollback;
-- Actual Storage HTTP upload, cross-user signed URL, real PDF type validation,
-- magic-link delivery and browser-session tests are covered in Stages 3/4/10.

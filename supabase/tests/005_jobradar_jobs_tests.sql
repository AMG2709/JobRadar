begin;
insert into jobradar_private.allowlist(email,display_name) values ('jobradar-job-test-a@example.invalid','Test A'),('jobradar-job-test-b@example.invalid','Test B');
insert into auth.users(id,email,email_confirmed_at,aud,role,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values
 ('a3333333-3333-4333-8333-333333333331','jobradar-job-test-a@example.invalid',now(),'authenticated','authenticated','{"provider":"email","providers":["email"]}','{}',now(),now()),
 ('b3333333-3333-4333-8333-333333333332','jobradar-job-test-b@example.invalid',now(),'authenticated','authenticated','{"provider":"email","providers":["email"]}','{}',now(),now());
set local role service_role;
insert into public.jobs(id,created_by,title,company,source_type,posting_text,content_hash) values ('c3333333-3333-4333-8333-333333333333','a3333333-3333-4333-8333-333333333331','Synthetic NOC job','Synthetic company','text','NOC monitoring',repeat('d',64));
insert into public.cv_documents(id,owner_id,label,original_filename,byte_size) values ('a3333333-3333-4333-8333-333333333334','a3333333-3333-4333-8333-333333333331','Synthetic CV','test.pdf',100);
update public.cv_documents set upload_state='ready',extracted_text='NOC monitoring',sha256=repeat('a',64) where id='a3333333-3333-4333-8333-333333333334';
insert into public.job_analyses(id,owner_id,job_id,best_cv_id,input_hash,model,verdict,fit_score,reason) values ('a3333333-3333-4333-8333-333333333335','a3333333-3333-4333-8333-333333333331','c3333333-3333-4333-8333-333333333333','a3333333-3333-4333-8333-333333333334',repeat('a',64),'test','apply',8,'Synthetic analysis');
insert into public.application_kits(owner_id,job_id,analysis_id,input_hash,model,email_subject,email_body) values ('a3333333-3333-4333-8333-333333333331','c3333333-3333-4333-8333-333333333333','a3333333-3333-4333-8333-333333333335',repeat('a',64),'test','Synthetic subject','Synthetic body');
do $$ declare f jsonb; s jsonb; begin
 f:=public.claim_job_ai('a3333333-3333-4333-8333-333333333331','c3333333-3333-4333-8333-333333333333','analyze_job',repeat('a',64));
 s:=public.claim_job_ai('a3333333-3333-4333-8333-333333333331','c3333333-3333-4333-8333-333333333333','analyze_job',repeat('a',64));
 if f->>'state'<>'running' or s->>'state'<>'queued' then raise exception 'FAIL: duplicate lease'; end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','a3333333-3333-4333-8333-333333333331',true);
select set_config('request.jwt.claims','{"sub":"a3333333-3333-4333-8333-333333333331","role":"authenticated"}',true);
insert into public.application_statuses(owner_id,job_id,status) values('a3333333-3333-4333-8333-333333333331','c3333333-3333-4333-8333-333333333333','applied');
insert into public.job_notes(owner_id,job_id,body) values('a3333333-3333-4333-8333-333333333331','c3333333-3333-4333-8333-333333333333','Synthetic private note');
insert into public.job_fit_badges(owner_id,job_id,recommended) values('a3333333-3333-4333-8333-333333333331','c3333333-3333-4333-8333-333333333333',true);
do $$ begin
 if not exists(select 1 from public.application_statuses where job_id='c3333333-3333-4333-8333-333333333333' and applied_at is not null) then raise exception 'FAIL: applied date'; end if;
 if not exists(select 1 from public.job_analyses where job_id='c3333333-3333-4333-8333-333333333333') then raise exception 'FAIL: owner read'; end if;
 if has_table_privilege('authenticated','public.job_analyses','INSERT') or has_table_privilege('authenticated','public.application_kits','INSERT') or has_table_privilege('authenticated','public.jobs','INSERT') or has_function_privilege('authenticated','public.claim_job_ai(uuid,uuid,text,text)','EXECUTE') then raise exception 'FAIL: privileged write access'; end if;
end $$;
select set_config('request.jwt.claim.sub','b3333333-3333-4333-8333-333333333332',true);
select set_config('request.jwt.claims','{"sub":"b3333333-3333-4333-8333-333333333332","role":"authenticated"}',true);
do $$ begin
 if not exists(select 1 from public.jobs where id='c3333333-3333-4333-8333-333333333333') or not exists(select 1 from public.application_statuses where job_id='c3333333-3333-4333-8333-333333333333') or not exists(select 1 from public.job_fit_badges where job_id='c3333333-3333-4333-8333-333333333333') then raise exception 'FAIL: shared data unavailable'; end if;
 if exists(select 1 from public.job_analyses where job_id='c3333333-3333-4333-8333-333333333333') or exists(select 1 from public.application_kits where job_id='c3333333-3333-4333-8333-333333333333') or exists(select 1 from public.job_notes where job_id='c3333333-3333-4333-8333-333333333333') or exists(select 1 from public.application_events where job_id='c3333333-3333-4333-8333-333333333333') then raise exception 'FAIL: cross-user private data leak'; end if;
 update public.application_statuses set status='saved' where job_id='c3333333-3333-4333-8333-333333333333' and owner_id='a3333333-3333-4333-8333-333333333331';
 if found then raise exception 'FAIL: cross-user status update'; end if;
end $$;
select set_config('request.jwt.claim.sub','a3333333-3333-4333-8333-333333333331',true);
select set_config('request.jwt.claims','{"sub":"a3333333-3333-4333-8333-333333333331","role":"authenticated"}',true);
update public.application_statuses set status='saved' where job_id='c3333333-3333-4333-8333-333333333333' and owner_id='a3333333-3333-4333-8333-333333333331';
do $$ begin
 if not exists(select 1 from public.application_statuses where job_id='c3333333-3333-4333-8333-333333333333' and status='saved' and applied_at is null) then raise exception 'FAIL: undo'; end if;
 if (select count(*) from public.application_events where job_id='c3333333-3333-4333-8333-333333333333')<>2 then raise exception 'FAIL: event history'; end if;
end $$;
reset role;
select 'ALL STAGE 5 JOB SECURITY TESTS PASSED. Test data will be rolled back.' as result;
rollback;

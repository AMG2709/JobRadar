-- Stage 4: all fixtures rolled back. Run after migration 004.
begin;
insert into jobradar_private.allowlist(email,display_name) values
 ('jobradar-cv-test-a@example.invalid','CV Test A'),
 ('jobradar-cv-test-b@example.invalid','CV Test B');
insert into auth.users(id,email,email_confirmed_at,aud,role,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values
 ('a1111111-1111-4111-8111-111111111111','jobradar-cv-test-a@example.invalid',now(),'authenticated','authenticated','{"provider":"email","providers":["email"]}','{}',now(),now()),
 ('b2222222-2222-4222-8222-222222222222','jobradar-cv-test-b@example.invalid',now(),'authenticated','authenticated','{"provider":"email","providers":["email"]}','{}',now(),now());
insert into public.preferences(owner_id) values('a1111111-1111-4111-8111-111111111111');
set local role service_role;
insert into public.cv_documents(id,owner_id,label,original_filename,byte_size) values
 ('a1111111-1111-4111-8111-111111111112','a1111111-1111-4111-8111-111111111111','Private test CV','test.pdf',100);
update public.cv_documents set upload_state='ready',extracted_text='Test telecom line',sha256=repeat('a',64) where id='a1111111-1111-4111-8111-111111111112';
select public.approve_cv_excerpt('a1111111-1111-4111-8111-111111111111','a1111111-1111-4111-8111-111111111112','[{"line":1,"text":"Test telecom line"}]'::jsonb);
do $$ declare first jsonb; second jsonb; begin
  first:=public.claim_cv_review('a1111111-1111-4111-8111-111111111111','a1111111-1111-4111-8111-111111111112',repeat('b',64));
  second:=public.claim_cv_review('a1111111-1111-4111-8111-111111111111','a1111111-1111-4111-8111-111111111112',repeat('b',64));
  if first->>'state'<>'running' or second->>'state'<>'queued' then raise exception 'FAIL: concurrent review lease'; end if;
  begin
    perform public.claim_cv_review('b2222222-2222-4222-8222-222222222222','a1111111-1111-4111-8111-111111111112',repeat('b',64));
    raise exception 'FAIL: cross-owner claim';
  exception when insufficient_privilege then null; end;
end $$;
insert into public.cv_reviews(owner_id,cv_id,input_hash,model,score) values
 ('a1111111-1111-4111-8111-111111111111','a1111111-1111-4111-8111-111111111112',repeat('b',64),'test',7);
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','a1111111-1111-4111-8111-111111111111',true);
select set_config('request.jwt.claims','{"sub":"a1111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
do $$ begin
  if (select count(*) from public.cv_documents where id='a1111111-1111-4111-8111-111111111112')<>1 then raise exception 'FAIL: owner read'; end if;
  if not exists(select 1 from public.cv_reviews where cv_id='a1111111-1111-4111-8111-111111111112') then raise exception 'FAIL: owner review read'; end if;
  begin
    update public.cv_documents set ai_approved_at=now() where id='a1111111-1111-4111-8111-111111111112';
    raise exception 'FAIL: forged approval';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.cv_reviews(cv_id,input_hash,model,score) values('a1111111-1111-4111-8111-111111111112',repeat('c',64),'fake',10);
    raise exception 'FAIL: forged review';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','b2222222-2222-4222-8222-222222222222',true);
select set_config('request.jwt.claims','{"sub":"b2222222-2222-4222-8222-222222222222","role":"authenticated"}',true);
do $$ begin
  if exists(select 1 from public.cv_documents where id='a1111111-1111-4111-8111-111111111112') or exists(select 1 from public.cv_reviews where cv_id='a1111111-1111-4111-8111-111111111112') then
    raise exception 'FAIL: cross-user CV or review leak';
  end if;
end $$;
reset role;
select public.approve_cv_excerpt('a1111111-1111-4111-8111-111111111111','a1111111-1111-4111-8111-111111111112','[]'::jsonb);
do $$ begin
  if exists(select 1 from public.cv_documents where id='a1111111-1111-4111-8111-111111111112' and ai_approved_at is not null) then raise exception 'FAIL: revocation'; end if;
end $$;
select 'ALL STAGE 4 CV SECURITY TESTS PASSED. Test data will be rolled back.' as result;
rollback;

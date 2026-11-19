begin;
do $$ begin
 if has_table_privilege('authenticated','public.chat_messages','insert') or has_table_privilege('authenticated','public.chat_messages','update') or has_function_privilege('authenticated','public.jobradar_append_chat(uuid,uuid,timestamptz,text,text)','execute') then raise exception 'FAIL: forged assistant content possible'; end if;
 if public.jobradar_create_chat('ffffffff-ffff-4fff-8fff-ffffffffffff') is not null then raise exception 'FAIL: unknown owner'; end if;
 if public.jobradar_append_chat('ffffffff-ffff-4fff-8fff-ffffffffffff','ffffffff-ffff-4fff-8fff-ffffffffffff',now(),'hello','world') then raise exception 'FAIL: invalid owner'; end if;
 if exists(select 1 from public.job_analyses where salary_kind='estimate') then raise exception 'FAIL: salary estimates remain'; end if;
end $$;
insert into jobradar_private.allowlist(email,display_name) values('chat-test-a@example.invalid','Chat Test A'),('chat-test-b@example.invalid','Chat Test B');
insert into auth.users(id,email,email_confirmed_at,aud,role,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values
 ('a1111111-1111-4111-8111-111111111111','chat-test-a@example.invalid',now(),'authenticated','authenticated','{"provider":"email","providers":["email"]}','{}',now(),now()),
 ('b2222222-2222-4222-8222-222222222222','chat-test-b@example.invalid',now(),'authenticated','authenticated','{"provider":"email","providers":["email"]}','{}',now(),now());
set local role service_role;
do $$ declare t uuid; stamp timestamptz; begin
 t:=public.jobradar_create_chat('a1111111-1111-4111-8111-111111111111');
 if t is null then raise exception 'FAIL: valid chat creation'; end if;
 select updated_at into stamp from public.chat_threads where id=t;
 if public.jobradar_append_chat('b2222222-2222-4222-8222-222222222222',t,stamp,'intruder','fake') then raise exception 'FAIL: cross-owner append'; end if;
 if not public.jobradar_append_chat('a1111111-1111-4111-8111-111111111111',t,stamp,'hello','world') then raise exception 'FAIL: owner append'; end if;
 if public.jobradar_append_chat('a1111111-1111-4111-8111-111111111111',t,stamp,'stale','fake') then raise exception 'FAIL: stale append'; end if;
 if (select count(*) from public.chat_messages where thread_id=t)<>2 then raise exception 'FAIL: atomic pair'; end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','a1111111-1111-4111-8111-111111111111',true);
select set_config('request.jwt.claims','{"sub":"a1111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
do $$ begin
 if (select count(*) from public.chat_messages where owner_id='a1111111-1111-4111-8111-111111111111')<>2 then raise exception 'FAIL: owner read'; end if;
end $$;
select set_config('request.jwt.claim.sub','b2222222-2222-4222-8222-222222222222',true);
select set_config('request.jwt.claims','{"sub":"b2222222-2222-4222-8222-222222222222","role":"authenticated"}',true);
do $$ begin
 if exists(select 1 from public.chat_threads where owner_id='a1111111-1111-4111-8111-111111111111') or exists(select 1 from public.chat_messages where owner_id='a1111111-1111-4111-8111-111111111111') then raise exception 'FAIL: cross-owner read'; end if;
end $$;
reset role;
select 'Stage 8 assistant security tests passed' as result;
rollback;

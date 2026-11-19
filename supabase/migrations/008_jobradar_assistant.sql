begin;
-- Only the verified backend may create assistant messages. Existing RLS keeps reads private.
revoke insert,update,delete on public.chat_threads,public.chat_messages from authenticated;
grant insert,update on public.chat_threads to service_role;
grant insert on public.chat_messages to service_role;
create function public.jobradar_create_chat(p_owner uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare new_id uuid;
begin
  perform 1 from public.members where id=p_owner for update;
  if not found or not exists(select 1 from jobradar_private.allowlist a join auth.users u on u.id=a.user_id where a.enabled and a.user_id=p_owner and lower(u.email)=a.email and u.email_confirmed_at is not null) then return null; end if;
  if (select count(*) from public.chat_threads where owner_id=p_owner)>=50 then return null; end if;
  insert into public.chat_threads(owner_id) values(p_owner) returning id into new_id;
  return new_id;
end $$;
create function public.jobradar_append_chat(p_owner uuid,p_thread uuid,p_expected timestamptz,p_user text,p_answer text) returns boolean
language plpgsql security definer set search_path='' as $$
declare current_title text;
begin
  select title into current_title from public.chat_threads where id=p_thread and owner_id=p_owner and updated_at=p_expected for update;
  if not found or not exists(select 1 from jobradar_private.allowlist a join auth.users u on u.id=a.user_id where a.enabled and a.user_id=p_owner and lower(u.email)=a.email and u.email_confirmed_at is not null) then return false; end if;
  if length(p_user) not between 1 and 16000 or length(p_answer) not between 1 and 40000 or (select count(*) from public.chat_messages where owner_id=p_owner and thread_id=p_thread)>=300 then return false; end if;
  insert into public.chat_messages(owner_id,thread_id,role,content,created_at) values(p_owner,p_thread,'user',p_user,clock_timestamp()),(p_owner,p_thread,'assistant',p_answer,clock_timestamp()+interval '1 millisecond');
  update public.chat_threads set title=case when current_title='New conversation' then left(regexp_replace(p_user,'[[:space:]]+',' ','g'),100) else current_title end where id=p_thread and owner_id=p_owner;
  return true;
end $$;
revoke all on function public.jobradar_create_chat(uuid) from public,anon,authenticated;
revoke all on function public.jobradar_append_chat(uuid,uuid,timestamptz,text,text) from public,anon,authenticated;
grant execute on function public.jobradar_create_chat(uuid),public.jobradar_append_chat(uuid,uuid,timestamptz,text,text) to service_role;
-- Remove unverified historical estimates; the original posting salary is untouched.
update public.job_analyses set salary_kind='unknown',estimated_monthly_min=null,estimated_monthly_max=null,salary_currency=null,salary_confidence=null,salary_basis=null where salary_kind='estimate';
alter table public.job_analyses add constraint jobradar_no_salary_estimates check(salary_kind in ('unknown','posted'));
commit;
select 'Stage 8 assistant migration installed successfully' as result;

-- Stage 4: server-verified CV upload, approval and cached AI review.
begin;
revoke insert,update,delete on public.cv_documents from authenticated;
revoke insert(id,owner_id,label,original_filename,byte_size),update(label,active,ai_excerpt,ai_approved_at) on public.cv_documents from authenticated;
grant insert(id,owner_id,label,original_filename,byte_size) on public.cv_documents to service_role;
grant update(label,active,ai_excerpt,ai_approved_at) on public.cv_documents to service_role;
revoke insert,update,delete on public.cv_reviews from authenticated;
grant insert on public.cv_reviews to service_role;
grant update(ai_redaction_acknowledged_at) on public.preferences to service_role;

-- Serialize upload allocations and cap storage usage even under concurrent requests.
create table jobradar_private.cv_upload_counters (
  owner_id uuid primary key references public.members(id) on delete cascade,
  day_start date not null,
  count integer not null check(count between 1 and 20)
);
alter table jobradar_private.cv_upload_counters enable row level security;
revoke all on jobradar_private.cv_upload_counters from public,anon,authenticated;
create function jobradar_private.limit_cv_count() returns trigger
language plpgsql security definer set search_path='' as $$
declare today date:=(clock_timestamp() at time zone 'UTC')::date;
begin
  perform 1 from public.members where id=new.owner_id for update;
  if (select count(*) from public.cv_documents where owner_id=new.owner_id) >= 10 then
    raise exception 'CV limit reached' using errcode='23514';
  end if;
  insert into jobradar_private.cv_upload_counters(owner_id,day_start,count) values(new.owner_id,today,1)
  on conflict(owner_id) do update set count=case when jobradar_private.cv_upload_counters.day_start=today then jobradar_private.cv_upload_counters.count+1 else 1 end,day_start=today
  where jobradar_private.cv_upload_counters.day_start<>today or jobradar_private.cv_upload_counters.count<20;
  if not found then raise exception 'Daily CV upload limit reached' using errcode='23514'; end if;
  return new;
end;
$$;
revoke all on function jobradar_private.limit_cv_count() from public,anon,authenticated;
create trigger jobradar_cv_limit before insert on public.cv_documents for each row execute function jobradar_private.limit_cv_count();

-- Pending/unverified bytes are never served through authenticated read policies.
drop policy jobradar_cv_read on storage.objects;
create policy jobradar_cv_read on storage.objects for select to authenticated
  using (bucket_id='jobradar-cvs' and (select jobradar_private.is_member()) and
    exists(select 1 from public.cv_documents c where c.owner_id=(select auth.uid()) and c.storage_path=storage.objects.name and c.upload_state='ready'));
drop policy jobradar_cv_delete on storage.objects;

create function public.approve_cv_excerpt(p_owner uuid,p_cv uuid,p_excerpt jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
  update public.cv_documents set ai_excerpt=p_excerpt,ai_approved_at=null
    where id=p_cv and owner_id=p_owner and upload_state='ready';
  if not found then raise exception 'CV unavailable' using errcode='42501'; end if;
  if jsonb_array_length(p_excerpt)>0 then
    update public.cv_documents set ai_approved_at=clock_timestamp() where id=p_cv and owner_id=p_owner;
    update public.preferences set ai_redaction_acknowledged_at=clock_timestamp() where owner_id=p_owner;
  end if;
end;
$$;
revoke all on function public.approve_cv_excerpt(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.approve_cv_excerpt(uuid,uuid,jsonb) to service_role;

-- Claim exactly one review attempt for a cache key, with a durable lease.
create function public.claim_cv_review(p_owner uuid,p_cv uuid,p_hash text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.ai_requests%rowtype; now_at timestamptz:=clock_timestamp();
begin
  if p_hash !~ '^[a-f0-9]{64}$' or not exists(
    select 1 from public.cv_documents c join jobradar_private.allowlist a on a.user_id=c.owner_id
    where c.id=p_cv and c.owner_id=p_owner and c.upload_state='ready' and c.ai_approved_at is not null and a.enabled
  ) then raise exception 'Access denied' using errcode='42501'; end if;
  insert into public.ai_requests(owner_id,operation,deduplication_key,arguments)
    values(p_owner,'review_cv',p_hash,jsonb_build_object('cv_id',p_cv))
    on conflict(owner_id,operation,deduplication_key) do nothing;
  select * into strict r from public.ai_requests where owner_id=p_owner and operation='review_cv' and deduplication_key=p_hash for update;
  if r.state='completed' then return jsonb_build_object('state','completed'); end if;
  if r.attempts>=8 or r.state in ('failed','cancelled') then
    if r.updated_at > now_at-interval '15 minutes' then return jsonb_build_object('state','failed'); end if;
    update public.ai_requests set attempts=0,state='queued',next_attempt_at=now_at,lease_until=null where id=r.id returning * into r;
  end if;
  if r.state='running' and r.lease_until>now_at then return jsonb_build_object('state','queued','retry_after',greatest(1,ceil(extract(epoch from r.lease_until-now_at))::integer)); end if;
  if r.next_attempt_at>now_at then return jsonb_build_object('state','queued','retry_after',greatest(1,ceil(extract(epoch from r.next_attempt_at-now_at))::integer)); end if;
  update public.ai_requests set state='running',attempts=attempts+1,lease_until=now_at+interval '90 seconds',error_code=null where id=r.id returning * into r;
  return jsonb_build_object('state','running','id',r.id,'attempts',r.attempts);
end;
$$;
revoke all on function public.claim_cv_review(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.claim_cv_review(uuid,uuid,text) to service_role;

do $$ begin
  if has_function_privilege('authenticated','public.claim_cv_review(uuid,uuid,text)','execute') or
     has_column_privilege('authenticated','public.cv_documents','ai_approved_at','update') or
     has_table_privilege('authenticated','public.cv_reviews','insert') then
    raise exception 'FAIL: server review write grants exposed';
  end if;
end $$;
commit;
select 'Stage 4 CV security migration installed successfully' as result;

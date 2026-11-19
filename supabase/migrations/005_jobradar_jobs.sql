begin;
-- Only the server may write extracted postings and evidence-based AI records.
revoke insert,update on public.jobs from authenticated;
revoke update(title,company,location,country,source_type,source_url,posting_text,requirements,contact_email,stated_salary,content_hash) on public.jobs from authenticated;
revoke insert,update,delete on public.job_analyses,public.application_kits from authenticated;
grant select,insert on public.jobs,public.job_analyses,public.application_kits to service_role;

-- Bound pool size to keep the free database and mobile list predictable.
create function jobradar_private.limit_jobs() returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform pg_advisory_xact_lock(725041);
  if (select count(*) from public.jobs)>=500 then raise exception 'Shared job pool limit reached' using errcode='23514'; end if;
  return new;
end; $$;
revoke all on function jobradar_private.limit_jobs() from public,anon,authenticated;
create trigger jobradar_job_limit before insert on public.jobs for each row execute function jobradar_private.limit_jobs();

create function public.claim_job_ai(p_owner uuid,p_job uuid,p_operation text,p_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.ai_requests%rowtype; now_at timestamptz:=clock_timestamp();
begin
  if p_operation not in ('analyze_job','draft_email') or p_hash !~ '^[a-f0-9]{64}$'
    or not exists(select 1 from jobradar_private.allowlist a join auth.users u on u.id=a.user_id where a.user_id=p_owner and a.enabled and lower(u.email)=a.email and u.email_confirmed_at is not null)
    or not exists(select 1 from public.jobs where id=p_job) then raise exception 'Access denied' using errcode='42501'; end if;
  insert into public.ai_requests(owner_id,operation,deduplication_key,arguments) values(p_owner,p_operation,p_hash,jsonb_build_object('job_id',p_job)) on conflict(owner_id,operation,deduplication_key) do nothing;
  select * into strict r from public.ai_requests where owner_id=p_owner and operation=p_operation and deduplication_key=p_hash for update;
  if r.state='completed' then return jsonb_build_object('state','completed'); end if;
  if r.attempts>=8 or r.state in ('failed','cancelled') then
    if r.updated_at>now_at-interval '15 minutes' then return jsonb_build_object('state','failed'); end if;
    update public.ai_requests set attempts=0,state='queued',next_attempt_at=now_at,lease_until=null where id=r.id returning * into r;
  end if;
  if r.state='running' and r.lease_until>now_at then return jsonb_build_object('state','queued','retry_after',greatest(1,ceil(extract(epoch from r.lease_until-now_at))::integer)); end if;
  if r.next_attempt_at>now_at then return jsonb_build_object('state','queued','retry_after',greatest(1,ceil(extract(epoch from r.next_attempt_at-now_at))::integer)); end if;
  update public.ai_requests set state='running',attempts=attempts+1,lease_until=now_at+interval '90 seconds',error_code=null where id=r.id returning * into r;
  return jsonb_build_object('state','running','id',r.id,'attempts',r.attempts);
end; $$;
revoke all on function public.claim_job_ai(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.claim_job_ai(uuid,uuid,text,text) to service_role;
commit;
select 'Stage 5 jobs migration installed successfully' as result;

-- Stage 6: private, source-backed job discovery. No automatic applications.
begin;
alter table public.suggested_jobs
  add column if not exists country text not null default '',
  add column if not exists location text not null default '',
  add column if not exists snippet text not null default '',
  add column if not exists source text not null default '',
  add column if not exists salary text not null default '',
  add column if not exists provider_updated_at timestamptz,
  add column if not exists last_seen_at timestamptz not null default now();
revoke insert,update on public.suggested_jobs from authenticated;
grant select,insert,update,delete on public.suggested_jobs to service_role;
create table public.discovery_runs (
  owner_id uuid primary key references public.members(id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  state text not null check (state in ('running','completed','partial','failed')),
  result_count integer not null default 0 check(result_count between 0 and 1000),
  message text not null default '' check(length(message)<=500)
);
alter table public.discovery_runs enable row level security;
revoke all on public.discovery_runs from public,anon,authenticated;
grant select on public.discovery_runs to authenticated;
grant select,insert,update on public.discovery_runs to service_role;
create policy own_read on public.discovery_runs for select to authenticated
  using ((select jobradar_private.is_member()) and owner_id=(select auth.uid()));

-- Scheduler can only select enabled, verified, onboarded members.
create function public.jobradar_discovery_targets() returns table(owner_id uuid,target_titles text[],ranked_countries text[],avoided_companies text[])
language sql stable security definer set search_path='' as $$
  select p.owner_id,p.target_titles,p.ranked_countries,p.avoided_companies
  from public.preferences p
  join jobradar_private.allowlist a on a.user_id=p.owner_id
  join auth.users u on a.user_id=u.id
  where a.enabled and lower(u.email)=a.email and u.email_confirmed_at is not null
$$;
revoke all on function public.jobradar_discovery_targets() from public,anon,authenticated;
grant execute on function public.jobradar_discovery_targets() to service_role;

-- One run per member per 6 hours, including manual requests. Prevent overlap.
create function public.jobradar_claim_discovery(p_owner uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare claimed uuid;
begin
  if not exists(select 1 from public.jobradar_discovery_targets() t where t.owner_id=p_owner) then return false; end if;
  insert into public.discovery_runs(owner_id,state) values(p_owner,'running')
  on conflict(owner_id) do update set started_at=now(),finished_at=null,state='running',result_count=0,message=''
    where discovery_runs.started_at < now()-interval '6 hours'
  returning owner_id into claimed;
  return claimed is not null;
end; $$;
revoke all on function public.jobradar_claim_discovery(uuid) from public,anon,authenticated;
grant execute on function public.jobradar_claim_discovery(uuid) to service_role;
commit;
select 'Stage 6 job discovery installed successfully' as result;

-- JobRadar Stage 3. Run once AFTER 001_jobradar_schema.sql.
begin;
alter table jobradar_private.allowlist
  add column login_window_started_at timestamptz,
  add column last_login_attempt_at timestamptz,
  add column login_attempt_count integer not null default 0 check(login_attempt_count between 0 and 5);

-- Only a server holding the Supabase secret may check a recipient before
-- requesting an email. No public membership-enumeration endpoint is exposed.
create function public.jobradar_can_request_magic_link(p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from jobradar_private.allowlist a
    join auth.users u on u.id=a.user_id
    join public.members m on m.id=u.id
    where a.enabled and a.email=lower(btrim(p_email))
      and lower(u.email)=a.email and u.email_confirmed_at is not null
  );
$$;
revoke all on function public.jobradar_can_request_magic_link(text) from public,anon,authenticated;
grant execute on function public.jobradar_can_request_magic_link(text) to service_role;

-- At most one attempt per minute and five per hour per allowed address.
-- The UPDATE is atomic across concurrent Vercel/Codespaces instances.
create function public.jobradar_claim_magic_link(p_email text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare requested_at timestamptz := clock_timestamp();
begin
  update jobradar_private.allowlist a
    set login_attempt_count=case when a.login_window_started_at is null or a.login_window_started_at <= requested_at-interval '1 hour' then 1 else a.login_attempt_count+1 end,
        login_window_started_at=case when a.login_window_started_at is null or a.login_window_started_at <= requested_at-interval '1 hour' then requested_at else a.login_window_started_at end,
        last_login_attempt_at=requested_at
    where a.email=lower(btrim(p_email)) and a.enabled
      and (a.last_login_attempt_at is null or a.last_login_attempt_at <= requested_at-interval '1 minute')
      and (a.login_window_started_at is null or a.login_window_started_at <= requested_at-interval '1 hour' or a.login_attempt_count<5)
      and exists (select 1 from auth.users u join public.members m on m.id=u.id where u.id=a.user_id and lower(u.email)=a.email and u.email_confirmed_at is not null);
  return found;
end;
$$;
revoke all on function public.jobradar_claim_magic_link(text) from public,anon,authenticated;
grant execute on function public.jobradar_claim_magic_link(text) to service_role;

-- The previous RLS policy on the allowlist still applies to all new columns.
-- Verify neither anonymous nor authenticated users can call these functions.
do $$ begin
  if has_function_privilege('anon','public.jobradar_can_request_magic_link(text)','execute') or has_function_privilege('authenticated','public.jobradar_can_request_magic_link(text)','execute') or has_function_privilege('anon','public.jobradar_claim_magic_link(text)','execute') or has_function_privilege('authenticated','public.jobradar_claim_magic_link(text)','execute') then
    raise exception 'FAIL: login allowlist or rate limiter is exposed';
  end if;
  if not has_function_privilege('service_role','public.jobradar_claim_magic_link(text)','execute') then raise exception 'FAIL: server grant missing'; end if;
  if public.jobradar_can_request_magic_link('outside@example.invalid') then raise exception 'FAIL: unauthorized login allowed'; end if;
end $$;
commit;
select 'Stage 3 auth migration installed successfully' as result;

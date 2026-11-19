-- JobRadar | Stage 1 | Fresh Supabase project migration (run once).
-- All timestamps are UTC timestamptz. Run as postgres in the SQL Editor.
-- Nothing here needs a secret key. No CVs or personal data are seeded.
begin;

create schema jobradar_private;
revoke all on schema jobradar_private from public, anon, authenticated;
grant usage on schema jobradar_private to authenticated;

create table jobradar_private.allowlist (
  email text primary key check (email = lower(btrim(email))),
  display_name text not null check (length(display_name) between 1 and 80),
  user_id uuid unique references auth.users(id) on delete set null,
  enabled boolean not null default true
);
alter table jobradar_private.allowlist enable row level security;
revoke all on jobradar_private.allowlist from public, anon, authenticated;
insert into jobradar_private.allowlist(email, display_name) values
  ('ahmeddmostafa.2709@gmail.com','Ahmed'),
  ('fatmagoda111999@gmail.com','Fatma');

-- Only display names are shared: no account email or private profile fields.
create table public.members (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(display_name) between 1 and 80),
  created_at timestamptz not null default now()
);

-- Check live Auth email, confirmation and bound UUID, not editable metadata
-- or an old email claim. Revoking allowlist access also revokes stale JWT access.
create function jobradar_private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from jobradar_private.allowlist a
    join auth.users u on u.id = a.user_id
    where u.id = auth.uid() and a.enabled
      and lower(u.email) = a.email and u.email_confirmed_at is not null
  );
$$;
revoke all on function jobradar_private.is_member() from public, anon, authenticated;
grant execute on function jobradar_private.is_member() to authenticated;

-- Optional early Auth API rejection (enable this hook in the dashboard).
-- The trigger below independently enforces the same rule at database level.
create function public.jobradar_before_user_created(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from jobradar_private.allowlist a
    where a.email = lower(event->'user'->>'email') and a.enabled
      and a.user_id is null) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error',jsonb_build_object('http_code',403,'message','Registration is not available.'));
end;
$$;
revoke all on function public.jobradar_before_user_created(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.jobradar_before_user_created(jsonb) to supabase_auth_admin;

create function jobradar_private.guard_auth_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if TG_OP = 'UPDATE' then
    if lower(new.email) is distinct from lower(old.email) then
      raise exception 'Account email changes are disabled.' using errcode = '42501';
    end if;
    return new;
  end if;
  if not exists (select 1 from jobradar_private.allowlist a
    where a.email = lower(new.email) and a.enabled and a.user_id is null) then
    raise exception 'Registration is not available.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create function jobradar_private.bind_auth_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare member_name text;
begin
  update jobradar_private.allowlist set user_id = new.id
    where email = lower(new.email) and enabled and user_id is null
    returning display_name into member_name;
  if not found then raise exception 'Registration is not available.' using errcode = '42501'; end if;
  insert into public.members(id, display_name) values (new.id, member_name);
  return new;
end;
$$;
revoke all on function jobradar_private.guard_auth_user(), jobradar_private.bind_auth_user() from public, anon, authenticated;
create trigger jobradar_guard_auth_user before insert or update of email on auth.users
  for each row execute function jobradar_private.guard_auth_user();
create trigger jobradar_bind_auth_user after insert on auth.users
  for each row execute function jobradar_private.bind_auth_user();
-- Also handle authorized accounts already created manually in the dashboard.
update jobradar_private.allowlist a set user_id = u.id from auth.users u
  where a.email = lower(u.email) and a.enabled;
insert into public.members(id,display_name)
  select user_id,display_name from jobradar_private.allowlist where user_id is not null;

create table public.preferences (
  owner_id uuid primary key default auth.uid() references public.members(id) on delete cascade,
  target_titles text[] not null default array['RAN Engineer','NOC Engineer','Major Incident Manager','Service Assurance Engineer','Telecom Automation Engineer','Telecom Data Analyst','Technical Support Engineer'],
  ranked_countries text[] not null default array['Egypt','United Arab Emirates','Saudi Arabia','Europe','Remote (Egypt eligible)'],
  minimum_monthly_salary numeric(14,2) check (minimum_monthly_salary >= 0),
  salary_currency text check (salary_currency ~ '^[A-Z]{3}$'),
  work_modes text[] not null default array['onsite','hybrid','remote'] check (work_modes <@ array['onsite','hybrid','remote']::text[]),
  seniority text[] not null default '{}',
  preferred_companies text[] not null default '{}',
  avoided_companies text[] not null default '{}',
  preferred_industries text[] not null default '{}',
  avoided_industries text[] not null default '{}',
  restrictions text[] not null default '{}',
  email_tone text not null default 'Concise, natural, professional engineering English' check (length(email_tone) <= 1000),
  signature text not null default '' check (length(signature) <= 2000),
  contact_email text check (length(contact_email) <= 320),
  ai_redaction_acknowledged_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((minimum_monthly_salary is null) = (salary_currency is null))
);

create table public.cv_documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.members(id) on delete cascade,
  label text not null check (length(btrim(label)) between 1 and 120),
  original_filename text not null check (length(original_filename) between 1 and 255),
  storage_path text generated always as (owner_id::text || '/' || id::text || '.pdf') stored,
  byte_size integer not null check (byte_size between 1 and 5242880),
  upload_state text not null default 'pending' check (upload_state in ('pending','ready','failed')),
  extracted_text text check (length(extracted_text) <= 250000),
  -- Exactly user-reviewed, non-identifying excerpts, with original line IDs.
  ai_excerpt jsonb not null default '[]' check (jsonb_typeof(ai_excerpt) = 'array' and octet_length(ai_excerpt::text) <= 250000),
  ai_approved_at timestamptz,
  sha256 text check (sha256 ~ '^[a-f0-9]{64}$'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(id,owner_id), unique(storage_path),
  check (upload_state <> 'ready' or (extracted_text is not null and length(btrim(extracted_text)) > 0 and sha256 is not null)),
  check (ai_approved_at is null or (upload_state = 'ready' and jsonb_array_length(ai_excerpt) > 0))
);
create index cv_documents_owner_idx on public.cv_documents(owner_id,active);

create table public.cv_reviews (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.members(id) on delete cascade,
  cv_id uuid not null,
  input_hash text not null check (input_hash ~ '^[a-f0-9]{64}$'),
  model text not null,
  score numeric(3,1) not null check (score between 0 and 10),
  missing_keywords text[] not null default '{}',
  section_issues jsonb not null default '[]' check (jsonb_typeof(section_issues) = 'array'),
  wording_issues jsonb not null default '[]' check (jsonb_typeof(wording_issues) = 'array'),
  prioritized_edits jsonb not null default '[]' check (jsonb_typeof(prioritized_edits) = 'array'),
  created_at timestamptz not null default now(),
  foreign key(cv_id,owner_id) references public.cv_documents(id,owner_id) on delete cascade,
  unique(owner_id,cv_id,input_hash)
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  created_by uuid default auth.uid() references public.members(id) on delete set null,
  title text not null check (length(btrim(title)) between 1 and 240),
  company text not null check (length(btrim(company)) between 1 and 240),
  company_key text generated always as (lower(btrim(company))) stored,
  location text not null default '' check (length(location) <= 300),
  country text not null default '' check (length(country) <= 100),
  source_type text not null check (source_type in ('link','text','screenshot','suggestion')),
  source_url text check (length(source_url) <= 2048 and source_url ~* '^https?://'),
  posting_text text not null check (length(btrim(posting_text)) between 1 and 100000),
  requirements text[] not null default '{}',
  contact_email text check (length(contact_email) <= 320 and position(lower(contact_email) in lower(posting_text)) > 0 and contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  stated_salary text check (length(stated_salary) <= 300),
  content_hash text not null unique check (content_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index jobs_company_idx on public.jobs(company_key);
create index jobs_country_idx on public.jobs(country);
create index jobs_recent_idx on public.jobs(created_at desc);

create table public.job_analyses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.members(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  best_cv_id uuid not null,
  input_hash text not null check (input_hash ~ '^[a-f0-9]{64}$'),
  model text not null,
  verdict text not null check (verdict in ('apply','apply_with_edits','skip')),
  fit_score numeric(3,1) not null check (fit_score between 0 and 10),
  reason text not null check (length(btrim(reason)) between 1 and 1500),
  matched_requirements jsonb not null default '[]' check (jsonb_typeof(matched_requirements) = 'array'),
  missing_requirements text[] not null default '{}',
  salary_kind text not null default 'unknown' check (salary_kind in ('posted','estimate','unknown')),
  salary_posted_text text,
  estimated_monthly_min numeric(14,2) check (estimated_monthly_min > 0),
  estimated_monthly_max numeric(14,2) check (estimated_monthly_max >= estimated_monthly_min),
  salary_currency text check (salary_currency ~ '^[A-Z]{3}$'),
  salary_confidence text check (salary_confidence in ('low','medium','high')),
  salary_basis text check (length(salary_basis) <= 1000),
  created_at timestamptz not null default now(),
  foreign key(best_cv_id,owner_id) references public.cv_documents(id,owner_id) on delete cascade,
  unique(owner_id,job_id,input_hash), unique(id,owner_id,job_id),
  check (
    (salary_kind = 'estimate' and salary_posted_text is null and estimated_monthly_min is not null and estimated_monthly_max is not null and salary_currency is not null and salary_confidence is not null and length(btrim(salary_basis)) > 0 and salary_basis is not null)
    or (salary_kind = 'posted' and salary_posted_text is not null and length(btrim(salary_posted_text)) > 0 and estimated_monthly_min is null and estimated_monthly_max is null and salary_confidence is null)
    or (salary_kind = 'unknown' and salary_posted_text is null and estimated_monthly_min is null and estimated_monthly_max is null and salary_currency is null and salary_confidence is null)
  )
);
create index job_analyses_lookup_idx on public.job_analyses(owner_id,job_id,created_at desc);

-- Only a member's voluntary recommendation is shared, never their analysis.
create table public.job_fit_badges (
  owner_id uuid not null default auth.uid() references public.members(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  recommended boolean not null,
  updated_at timestamptz not null default now(),
  primary key(owner_id,job_id)
);
create index job_fit_badges_job_idx on public.job_fit_badges(job_id);

-- Shared current state only. No notes or AI evidence in this table.
create table public.application_statuses (
  owner_id uuid not null default auth.uid() references public.members(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  status text not null default 'saved' check (status in ('saved','applied','interview','offer','rejected','no_response')),
  applied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(owner_id,job_id),
  check ((status = 'saved') = (applied_at is null))
);
create index application_statuses_job_idx on public.application_statuses(job_id);
create index application_statuses_owner_status_idx on public.application_statuses(owner_id,status,applied_at desc);

create table public.application_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.members(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  previous_status text check (previous_status in ('saved','applied','interview','offer','rejected','no_response')),
  new_status text not null check (new_status in ('saved','applied','interview','offer','rejected','no_response')),
  previous_applied_at timestamptz,
  new_applied_at timestamptz,
  created_at timestamptz not null default now()
);
create index application_events_history_idx on public.application_events(owner_id,job_id,created_at desc);

create table public.job_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.members(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index job_notes_owner_job_idx on public.job_notes(owner_id,job_id);

create table public.application_kits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.members(id) on delete cascade,
  job_id uuid not null,
  analysis_id uuid not null,
  input_hash text not null check (input_hash ~ '^[a-f0-9]{64}$'),
  model text not null,
  email_subject text not null check (length(email_subject) between 1 and 240),
  email_body text not null check (length(email_body) between 1 and 10000),
  cv_edits jsonb not null default '[]' check (jsonb_typeof(cv_edits) = 'array'),
  created_at timestamptz not null default now(),
  foreign key(analysis_id,owner_id,job_id) references public.job_analyses(id,owner_id,job_id) on delete cascade,
  unique(owner_id,job_id,input_hash)
);

create table public.chat_threads (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.members(id) on delete cascade,
  title text not null default 'New conversation' check (length(title) between 1 and 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(id,owner_id)
);
create index chat_threads_recent_idx on public.chat_threads(owner_id,updated_at desc);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.members(id) on delete cascade,
  thread_id uuid not null,
  role text not null check (role in ('user','assistant','tool')),
  content text not null check (length(content) <= 100000),
  tool_name text check (length(tool_name) <= 80),
  tool_payload jsonb check (octet_length(tool_payload::text) <= 100000),
  created_at timestamptz not null default now(),
  foreign key(thread_id,owner_id) references public.chat_threads(id,owner_id) on delete cascade
);
create index chat_messages_thread_idx on public.chat_messages(owner_id,thread_id,created_at,id);

-- Server-written action proposals. Only the owner can SELECT these records.
create table public.pending_actions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.members(id) on delete cascade,
  thread_id uuid not null,
  action text not null check (action in ('save_job','analyze_job','update_status','draft_email','review_cv','update_preferences','delete_data')),
  arguments jsonb not null check (jsonb_typeof(arguments) = 'object' and octet_length(arguments::text) <= 100000),
  state text not null default 'awaiting_confirmation' check (state in ('awaiting_confirmation','confirmed','cancelled','executed','expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '15 minutes'),
  confirmed_at timestamptz,
  executed_at timestamptz,
  foreign key(thread_id,owner_id) references public.chat_threads(id,owner_id) on delete cascade,
  check (expires_at > created_at)
);
create index pending_actions_owner_idx on public.pending_actions(owner_id,state,expires_at);

create table public.suggested_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.members(id) on delete cascade,
  title text not null,
  company text not null,
  url text not null check (url ~* '^https?://' and length(url) <= 2048),
  why_fit text not null,
  score numeric(3,1) check (score between 0 and 10),
  verified boolean not null default false,
  created_at timestamptz not null default now(),
  unique(owner_id,url)
);

-- Durable server-only writes; no background worker or paid scheduler needed.
create table public.ai_requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.members(id) on delete cascade,
  operation text not null check (operation in ('extract_job','analyze_job','draft_email','review_cv','chat','suggest_jobs')),
  deduplication_key text not null check (length(deduplication_key) between 1 and 160),
  arguments jsonb not null default '{}' check (jsonb_typeof(arguments) = 'object' and octet_length(arguments::text) <= 100000),
  state text not null default 'queued' check (state in ('queued','running','completed','failed','cancelled')),
  attempts integer not null default 0 check (attempts between 0 and 8),
  next_attempt_at timestamptz not null default now(),
  lease_until timestamptz,
  error_code text check (length(error_code) <= 80),
  result_ref uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id,operation,deduplication_key)
);
create index ai_requests_owner_queue_idx on public.ai_requests(owner_id,state,next_attempt_at);

-- Rate limits: a controlled RPC increments four counters atomically.
-- Adjust these conservative application limits via SQL when the actual Google
-- AI Studio quota is known. These are NOT Google's published quotas.
create table jobradar_private.ai_limits (
  singleton boolean primary key default true check (singleton),
  per_user_minute integer not null check (per_user_minute > 0),
  per_user_day integer not null check (per_user_day > 0),
  project_minute integer not null check (project_minute > 0),
  project_day integer not null check (project_day > 0)
);
insert into jobradar_private.ai_limits values(true,3,20,5,40);
create table jobradar_private.ai_counters (
  scope text not null,
  window_kind text not null check (window_kind in ('minute','day')),
  window_start timestamptz not null,
  count integer not null check (count >= 1),
  primary key(scope,window_kind,window_start)
);
alter table jobradar_private.ai_limits enable row level security;
alter table jobradar_private.ai_counters enable row level security;
revoke all on jobradar_private.ai_limits,jobradar_private.ai_counters from public,anon,authenticated;

create function public.consume_ai_quota() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  cfg jobradar_private.ai_limits%rowtype;
  user_scope text;
  minute_start timestamptz;
  day_start timestamptz;
  next_day timestamptz;
  retry_seconds integer;
begin
  if not jobradar_private.is_member() then raise exception 'Access denied' using errcode='42501'; end if;
  user_scope := auth.uid()::text;
  -- A row lock serializes quota changes across simultaneous server instances.
  select * into strict cfg from jobradar_private.ai_limits where singleton for update;
  minute_start := date_trunc('minute',clock_timestamp());
  day_start := date_trunc('day',clock_timestamp() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles';
  next_day := (date_trunc('day',clock_timestamp() at time zone 'America/Los_Angeles') + interval '1 day') at time zone 'America/Los_Angeles';
  if exists (select 1 from jobradar_private.ai_counters c where c.window_kind='day' and c.window_start=day_start and ((c.scope=user_scope and c.count>=cfg.per_user_day) or (c.scope='project' and c.count>=cfg.project_day))) then
    retry_seconds := greatest(1,ceil(extract(epoch from next_day-clock_timestamp()))::integer);
    return jsonb_build_object('allowed',false,'retry_after',retry_seconds);
  end if;
  if exists (select 1 from jobradar_private.ai_counters c where c.window_kind='minute' and c.window_start=minute_start and ((c.scope=user_scope and c.count>=cfg.per_user_minute) or (c.scope='project' and c.count>=cfg.project_minute))) then
    retry_seconds := greatest(1,ceil(extract(epoch from minute_start+interval '1 minute'-clock_timestamp()))::integer);
    return jsonb_build_object('allowed',false,'retry_after',retry_seconds);
  end if;
  insert into jobradar_private.ai_counters(scope,window_kind,window_start,count) values
    (user_scope,'minute',minute_start,1),('project','minute',minute_start,1),
    (user_scope,'day',day_start,1),('project','day',day_start,1)
  on conflict(scope,window_kind,window_start) do update set count=jobradar_private.ai_counters.count+1;
  delete from jobradar_private.ai_counters where window_start < clock_timestamp()-interval '8 days';
  return jsonb_build_object('allowed',true,'retry_after',0);
end;
$$;
revoke all on function public.consume_ai_quota() from public,anon,authenticated;
grant execute on function public.consume_ai_quota() to authenticated;

-- Normalize updated timestamps and invalidate redaction approval if CV text
-- or excerpts are edited. The application re-approves in a separate update.
create function jobradar_private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := clock_timestamp(); return new; end;
$$;
create function jobradar_private.invalidate_cv_approval() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.extracted_text is distinct from old.extracted_text or new.ai_excerpt is distinct from old.ai_excerpt or new.sha256 is distinct from old.sha256 then new.ai_approved_at := null; end if;
  return new;
end;
$$;
create function jobradar_private.set_application_dates() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status='saved' then new.applied_at := null;
  elsif TG_OP='INSERT' then new.applied_at := clock_timestamp();
  else new.applied_at := coalesce(old.applied_at,clock_timestamp()); end if;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
create function jobradar_private.record_application_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if TG_OP='INSERT' then
    insert into public.application_events(owner_id,job_id,new_status,new_applied_at) values(new.owner_id,new.job_id,new.status,new.applied_at);
  elsif old.status is distinct from new.status then
    insert into public.application_events(owner_id,job_id,previous_status,new_status,previous_applied_at,new_applied_at) values(new.owner_id,new.job_id,old.status,new.status,old.applied_at,new.applied_at);
  end if;
  return new;
end;
$$;
revoke all on function jobradar_private.touch_updated_at(),jobradar_private.invalidate_cv_approval(),jobradar_private.set_application_dates(),jobradar_private.record_application_event() from public,anon,authenticated;
create trigger jobradar_cv_approval before update on public.cv_documents for each row execute function jobradar_private.invalidate_cv_approval();
create trigger jobradar_application_dates before insert or update on public.application_statuses for each row execute function jobradar_private.set_application_dates();
create trigger jobradar_application_history after insert or update on public.application_statuses for each row execute function jobradar_private.record_application_event();

do $$
declare t text;
begin
  foreach t in array array['preferences','cv_documents','jobs','job_fit_badges','job_notes','chat_threads','ai_requests'] loop
    execute format('create trigger jobradar_touch before update on public.%I for each row execute function jobradar_private.touch_updated_at()',t);
  end loop;
end;
$$;

-- Private data: read/write owner only, every statement checks live allowlist.
-- Explicit table-level grants: Data API auto-grants are OFF.
do $$
declare t text;
begin
  foreach t in array array['preferences','cv_reviews','job_analyses','job_notes','application_kits','chat_threads','chat_messages','suggested_jobs'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select,insert,update,delete on public.%I to authenticated',t);
    execute format('create policy own_rows on public.%I for all to authenticated using ((select jobradar_private.is_member()) and owner_id=(select auth.uid())) with check ((select jobradar_private.is_member()) and owner_id=(select auth.uid()))',t);
  end loop;
  -- Events, confirmation and queue records are owner-read, server-write.
  foreach t in array array['application_events','pending_actions','ai_requests'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('create policy own_read on public.%I for select to authenticated using ((select jobradar_private.is_member()) and owner_id=(select auth.uid()))',t);
  end loop;
end;
$$;

-- Users cannot forge the server-verified extraction state or change CV IDs.
-- The extraction endpoint must authenticate, read the owner-scoped pending
-- CV, validate the actual bytes, then update only that same owner+ID as server.
alter table public.cv_documents enable row level security;
revoke all on public.cv_documents from public,anon,authenticated;
grant select,delete on public.cv_documents to authenticated;
grant insert(id,owner_id,label,original_filename,byte_size) on public.cv_documents to authenticated;
grant update(label,active,ai_excerpt,ai_approved_at) on public.cv_documents to authenticated;
grant update(upload_state,extracted_text,sha256,byte_size) on public.cv_documents to service_role;
create policy own_rows on public.cv_documents for all to authenticated
  using ((select jobradar_private.is_member()) and owner_id=(select auth.uid()))
  with check ((select jobradar_private.is_member()) and owner_id=(select auth.uid()));

alter table public.members enable row level security;
revoke all on public.members from public,anon,authenticated;
grant select on public.members to authenticated;
create policy member_directory on public.members for select to authenticated using ((select jobradar_private.is_member()));

alter table public.jobs enable row level security;
revoke all on public.jobs from public,anon,authenticated;
grant select,insert on public.jobs to authenticated;
grant update(title,company,location,country,source_type,source_url,posting_text,requirements,contact_email,stated_salary,content_hash) on public.jobs to authenticated;
create policy jobs_read on public.jobs for select to authenticated using ((select jobradar_private.is_member()));
create policy jobs_insert on public.jobs for insert to authenticated with check ((select jobradar_private.is_member()) and created_by=(select auth.uid()));
create policy jobs_update on public.jobs for update to authenticated using ((select jobradar_private.is_member()) and created_by=(select auth.uid())) with check ((select jobradar_private.is_member()) and created_by=(select auth.uid()));
-- No authenticated DELETE of shared postings. Removing personal data must not
-- erase the other user's application and analysis history.

alter table public.application_statuses enable row level security;
revoke all on public.application_statuses from public,anon,authenticated;
grant select on public.application_statuses to authenticated;
grant insert(owner_id,job_id,status) on public.application_statuses to authenticated;
grant update(status) on public.application_statuses to authenticated;
create policy status_read on public.application_statuses for select to authenticated using ((select jobradar_private.is_member()));
create policy status_insert on public.application_statuses for insert to authenticated with check ((select jobradar_private.is_member()) and owner_id=(select auth.uid()));
create policy status_update on public.application_statuses for update to authenticated using ((select jobradar_private.is_member()) and owner_id=(select auth.uid())) with check ((select jobradar_private.is_member()) and owner_id=(select auth.uid()));

alter table public.job_fit_badges enable row level security;
revoke all on public.job_fit_badges from public,anon,authenticated;
grant select,insert,delete on public.job_fit_badges to authenticated;
grant update(recommended) on public.job_fit_badges to authenticated;
create policy badge_read on public.job_fit_badges for select to authenticated using ((select jobradar_private.is_member()));
create policy badge_insert on public.job_fit_badges for insert to authenticated with check ((select jobradar_private.is_member()) and owner_id=(select auth.uid()));
create policy badge_update on public.job_fit_badges for update to authenticated using ((select jobradar_private.is_member()) and owner_id=(select auth.uid())) with check ((select jobradar_private.is_member()) and owner_id=(select auth.uid()));
create policy badge_delete on public.job_fit_badges for delete to authenticated using ((select jobradar_private.is_member()) and owner_id=(select auth.uid()));

-- Only narrowly scoped server administrative operations use the secret key.
grant usage on schema public to authenticated,service_role;
grant select,insert,update,delete on public.pending_actions,public.ai_requests to service_role;
grant select,delete on public.members to service_role;
grant select,delete on public.preferences,public.cv_documents,public.cv_reviews,public.job_analyses,public.application_statuses,public.application_events,public.job_notes,public.application_kits,public.job_fit_badges,public.chat_threads,public.chat_messages,public.suggested_jobs to service_role;

-- Private storage, 5 MiB PDFs. Use the Storage API for bytes and deletion.
-- A browser MIME type is not proof of PDF content; the app verifies file bytes
-- and parses it before setting upload_state=ready. No public file URLs.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values('jobradar-cvs','jobradar-cvs',false,5242880,array['application/pdf']);

-- A restrictive policy also prevents any existing permissive policy granting
-- broad storage access from crossing the JobRadar CV bucket boundary.
create policy jobradar_cv_boundary on storage.objects as restrictive for all to public
  using (bucket_id <> 'jobradar-cvs' or ((select jobradar_private.is_member()) and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.pdf$' and split_part(name,'/',1)=(select auth.uid())::text))
  with check (bucket_id <> 'jobradar-cvs' or ((select jobradar_private.is_member()) and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.pdf$' and split_part(name,'/',1)=(select auth.uid())::text));
-- The restrictive expression may be evaluated for anon too. Give anon only
-- access to the boolean check, which returns false without a bound JWT.
grant usage on schema jobradar_private to anon;
grant execute on function jobradar_private.is_member() to anon;
create policy jobradar_cv_read on storage.objects for select to authenticated
  using (bucket_id='jobradar-cvs' and (select jobradar_private.is_member()) and split_part(name,'/',1)=(select auth.uid())::text);
create policy jobradar_cv_upload on storage.objects for insert to authenticated
  with check (bucket_id='jobradar-cvs' and (select jobradar_private.is_member()) and split_part(name,'/',1)=(select auth.uid())::text
    and exists(select 1 from public.cv_documents c where c.owner_id=(select auth.uid()) and c.storage_path=storage.objects.name and c.upload_state='pending'));
create policy jobradar_cv_delete on storage.objects for delete to authenticated
  using (bucket_id='jobradar-cvs' and (select jobradar_private.is_member()) and split_part(name,'/',1)=(select auth.uid())::text);
-- Never overwrite an extracted PDF. A replacement is a new CV UUID.
create policy jobradar_cv_no_overwrite on storage.objects as restrictive for update to public
  using (bucket_id <> 'jobradar-cvs') with check (bucket_id <> 'jobradar-cvs');

commit;

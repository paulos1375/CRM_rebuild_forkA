-- AKTA profile (spec/13): company information from akta.pro, the Industry list, and the request log that
-- keeps the monthly credit limit.
--
-- Same approach as the other write functions: the application plans (src/lib/domain/akta.ts) and these functions
-- store the plan in one transaction. They run as the caller (security invoker), are executable by service_role
-- only, and raise a code as the exception message when a guard fails, because the state can have changed
-- between reading and writing.

-- 1. The Industry list ------------------------------------------------------------------------------

create table public.industries (
  id bigint generated always as identity primary key,
  -- akta.pro's code, empty for an industry of our own.
  code text unique check (code is null or char_length(code) between 1 and 100),
  label text not null check (label = btrim(label) and char_length(label) between 1 and 200),
  created_at timestamptz not null default now()
);

-- A label is unique ignoring case and spaces around it.
create unique index industries_label_key on public.industries (lower(label));

-- The industries already typed on companies become entries without a code (spec/13 rule 9).
insert into public.industries (label)
select distinct on (lower(btrim(industry))) btrim(industry)
from public.companies
where industry is not null and btrim(industry) <> ''
order by lower(btrim(industry)), btrim(industry);

-- 2. The six sections --------------------------------------------------------------------------------
-- One record per company and section. akta.pro's answer for the section is kept as it was returned, so
-- whatever it returns beyond the fields the spec names is not lost and list items keep their structure.

create table public.akta_firmographic (
  company_id bigint primary key references public.companies (id),
  akta_id text not null,
  fetched_at timestamptz not null default now(),
  data jsonb not null check (jsonb_typeof(data) = 'object')
);
create table public.akta_business_model (like public.akta_firmographic including all);
create table public.akta_company_assessment (like public.akta_firmographic including all);
create table public.akta_industry (like public.akta_firmographic including all);
create table public.akta_location (like public.akta_firmographic including all);
create table public.akta_technology (like public.akta_firmographic including all);

alter table public.akta_business_model add foreign key (company_id) references public.companies (id);
alter table public.akta_company_assessment add foreign key (company_id) references public.companies (id);
alter table public.akta_industry add foreign key (company_id) references public.companies (id);
alter table public.akta_location add foreign key (company_id) references public.companies (id);
alter table public.akta_technology add foreign key (company_id) references public.companies (id);

-- 3. The request log (spec/13 rule 17) ---------------------------------------------------------------
-- The only place the monthly count comes from. It is kept when a profile is removed.

create table public.akta_requests (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.companies (id),
  requested_by bigint not null references public.app_users (id),
  requested_at timestamptz not null default now(),
  -- The credits akta.pro reported, the expected 9.5 while the request runs, and 0 for a failed one.
  credits numeric(6, 2) not null default 0 check (credits >= 0),
  status text not null default 'running' check (status in ('running', 'done', 'failed'))
);
create index akta_requests_requested_at_idx on public.akta_requests (requested_at);
create index akta_requests_company_id_idx on public.akta_requests (company_id);
create index akta_requests_requested_by_idx on public.akta_requests (requested_by);

alter table public.industries enable row level security;
alter table public.akta_firmographic enable row level security;
alter table public.akta_business_model enable row level security;
alter table public.akta_company_assessment enable row level security;
alter table public.akta_industry enable row level security;
alter table public.akta_location enable row level security;
alter table public.akta_technology enable row level security;
alter table public.akta_requests enable row level security;

-- 4. Timeline ----------------------------------------------------------------------------------------

alter table public.timeline_entries drop constraint timeline_entries_entry_type_check;
alter table public.timeline_entries add constraint timeline_entries_entry_type_check check (entry_type in (
  'note', 'next_action_completed', 'next_action_removed', 'created',
  'stage_changed', 'owner_changed', 'deal_value_changed', 'next_action_changed',
  'reopened', 'relationship_promoted', 'company_changed', 'archived', 'restored',
  'delivery_dates_set', 'staffing_changed', 'process_started', 'process_stage_completed',
  'process_completed', 'process_cancelled', 'process_escalated', 'task_added', 'task_done',
  'task_skipped', 'task_reassigned', 'task_due_date_changed', 'process_owner_changed',
  'project_created', 'project_completed', 'project_suspended', 'project_resumed',
  'project_cancelled', 'project_dates_changed', 'project_lead_changed', 'akta_profile'
));

-- 5. Functions ---------------------------------------------------------------------------------------

-- Starts a request: checks the guards and logs it as running with its expected credits, in one step under a
-- lock, so several requests started at the same moment cannot pass the limit together (rule 17).
--   p_expected  the credits expected for the request (9.5)
--   p_limit     the monthly limit
--   p_from, p_to  the calendar month in Amsterdam time, as timestamps ([p_from, p_to))
-- Guards: company_not_found, company_archived, profile_exists, limit_reached.
create function public.begin_akta_request(
  p_company_id bigint,
  p_actor bigint,
  p_expected numeric,
  p_limit numeric,
  p_from timestamptz,
  p_to timestamptz
)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_company public.companies%rowtype;
  v_used numeric;
  v_id bigint;
begin
  perform pg_advisory_xact_lock(hashtext('akta_requests'));
  -- A request that has been running for ten minutes died on the way (the server stopped): it spent nothing the
  -- application knows of, so it no longer blocks the company and no longer counts.
  update public.akta_requests set status = 'failed', credits = 0 where status = 'running' and requested_at < now() - interval '10 minutes';
  select * into v_company from public.companies where id = p_company_id for update;
  if not found then
    raise exception 'company_not_found';
  end if;
  if v_company.archived then
    raise exception 'company_archived';
  end if;
  -- One profile per company, and not a second request for the same company while one runs.
  if exists (select 1 from public.akta_firmographic where company_id = p_company_id)
     or exists (select 1 from public.akta_requests where company_id = p_company_id and status = 'running') then
    raise exception 'profile_exists';
  end if;
  select coalesce(sum(credits), 0) into v_used
  from public.akta_requests
  where status in ('running', 'done') and requested_at >= p_from and requested_at < p_to;
  if v_used + p_expected > p_limit then
    raise exception 'limit_reached';
  end if;
  insert into public.akta_requests (company_id, requested_by, credits, status)
  values (p_company_id, p_actor, p_expected, 'running')
  returning id into v_id;
  return v_id;
end;
$$;

-- A request that failed: it spent nothing and the company is untouched.
create function public.fail_akta_request(p_request_id bigint)
returns void
language sql
set search_path = ''
as $$
  update public.akta_requests set status = 'failed', credits = 0 where id = p_request_id and status = 'running';
$$;

-- Adds an industry of our own (without a code), or returns the id of the one with this label.
create function public.ensure_industry(p_label text)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_id bigint;
  v_label text := btrim(p_label);
begin
  select id into v_id from public.industries where lower(label) = lower(v_label);
  if found then
    return v_id;
  end if;
  insert into public.industries (label) values (v_label) on conflict do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.industries where lower(label) = lower(v_label);
  end if;
  return v_id;
end;
$$;

-- Stores a fetched profile: the six records, the new industries, the values copied into empty company fields,
-- the request as done with its credits, and one timeline entry. The copy only fills a field that is still empty
-- (rule 8), and the entry lists what was really filled in.
--   p_sections    { firmographic, business_model, company_assessment, industry, location, technology }, each as returned
--   p_industries  [{ code, label }]  every industry of the answer
--   p_copy        { size, website, industry, city, country } the values to copy when the field is empty
--   p_detail      the start of the entry, "AKTA profile fetched from akta.pro. 9.5 credits."
-- Guards: company_not_found, profile_exists, request_not_running.
create function public.store_akta_profile(
  p_request_id bigint,
  p_company_id bigint,
  p_akta_id text,
  p_sections jsonb,
  p_credits numeric,
  p_industries jsonb,
  p_copy jsonb,
  p_detail text,
  p_actor bigint
)
returns text[]
language plpgsql
set search_path = ''
as $$
declare
  v_company public.companies%rowtype;
  v_filled text[] := '{}';
  v_item jsonb;
  v_label text;
begin
  perform pg_advisory_xact_lock(hashtext('akta_requests'));
  perform 1 from public.akta_requests where id = p_request_id and company_id = p_company_id and status = 'running';
  if not found then
    raise exception 'request_not_running';
  end if;
  select * into v_company from public.companies where id = p_company_id for update;
  if not found then
    raise exception 'company_not_found';
  end if;
  if exists (select 1 from public.akta_firmographic where company_id = p_company_id) then
    raise exception 'profile_exists';
  end if;

  insert into public.akta_firmographic (company_id, akta_id, data) values (p_company_id, p_akta_id, coalesce(p_sections -> 'firmographic', '{}'::jsonb));
  insert into public.akta_business_model (company_id, akta_id, data) values (p_company_id, p_akta_id, coalesce(p_sections -> 'business_model', '{}'::jsonb));
  insert into public.akta_company_assessment (company_id, akta_id, data) values (p_company_id, p_akta_id, coalesce(p_sections -> 'company_assessment', '{}'::jsonb));
  insert into public.akta_industry (company_id, akta_id, data) values (p_company_id, p_akta_id, coalesce(p_sections -> 'industry', '{}'::jsonb));
  insert into public.akta_location (company_id, akta_id, data) values (p_company_id, p_akta_id, coalesce(p_sections -> 'location', '{}'::jsonb));
  insert into public.akta_technology (company_id, akta_id, data) values (p_company_id, p_akta_id, coalesce(p_sections -> 'technology', '{}'::jsonb));

  -- Every industry of the answer joins the list once, by its code. An existing entry is never changed.
  for v_item in select * from jsonb_array_elements(coalesce(p_industries, '[]'::jsonb)) loop
    v_label := btrim(v_item ->> 'label');
    if v_label is not null and v_label <> '' and not exists (select 1 from public.industries where code = v_item ->> 'code' or lower(label) = lower(v_label)) then
      insert into public.industries (code, label) values (nullif(v_item ->> 'code', ''), left(v_label, 200));
    end if;
  end loop;

  -- Copy into empty fields only.
  if nullif(p_copy ->> 'size', '') is not null and v_company.size is null then
    update public.companies set size = p_copy ->> 'size' where id = p_company_id;
    v_filled := v_filled || ('size ' || (p_copy ->> 'size'));
  end if;
  if nullif(p_copy ->> 'website', '') is not null and coalesce(btrim(v_company.website), '') = '' then
    update public.companies set website = p_copy ->> 'website' where id = p_company_id;
    v_filled := v_filled || 'website'::text;
  end if;
  if nullif(p_copy ->> 'industry', '') is not null and coalesce(btrim(v_company.industry), '') = '' then
    update public.companies set industry = p_copy ->> 'industry' where id = p_company_id;
    v_filled := v_filled || 'industry'::text;
  end if;
  if nullif(p_copy ->> 'city', '') is not null and coalesce(btrim(v_company.city), '') = '' then
    update public.companies set city = p_copy ->> 'city' where id = p_company_id;
    v_filled := v_filled || 'city'::text;
  end if;
  if nullif(p_copy ->> 'country', '') is not null and coalesce(btrim(v_company.country), '') = '' then
    update public.companies set country = p_copy ->> 'country' where id = p_company_id;
    v_filled := v_filled || 'country'::text;
  end if;

  update public.akta_requests set status = 'done', credits = p_credits where id = p_request_id;

  insert into public.timeline_entries (company_id, entry_type, detail, actor_id)
  values (
    p_company_id,
    'akta_profile',
    case when cardinality(v_filled) > 0 then p_detail || ' Filled in: ' || array_to_string(v_filled, ', ') else p_detail end,
    p_actor
  );
  return v_filled;
end;
$$;

-- Removes the profile of a company: the six records. The request log, the copied values and the Industry list
-- stay as they are (rule 16). Guards: company_not_found, company_archived, no_profile.
create function public.remove_akta_profile(p_company_id bigint, p_detail text, p_actor bigint)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_company public.companies%rowtype;
begin
  select * into v_company from public.companies where id = p_company_id for update;
  if not found then
    raise exception 'company_not_found';
  end if;
  if v_company.archived then
    raise exception 'company_archived';
  end if;
  if not exists (select 1 from public.akta_firmographic where company_id = p_company_id) then
    raise exception 'no_profile';
  end if;
  delete from public.akta_firmographic where company_id = p_company_id;
  delete from public.akta_business_model where company_id = p_company_id;
  delete from public.akta_company_assessment where company_id = p_company_id;
  delete from public.akta_industry where company_id = p_company_id;
  delete from public.akta_location where company_id = p_company_id;
  delete from public.akta_technology where company_id = p_company_id;
  insert into public.timeline_entries (company_id, entry_type, detail, actor_id)
  values (p_company_id, 'akta_profile', p_detail, p_actor);
end;
$$;

revoke execute on function public.begin_akta_request(bigint, bigint, numeric, numeric, timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public.fail_akta_request(bigint) from public, anon, authenticated;
revoke execute on function public.ensure_industry(text) from public, anon, authenticated;
revoke execute on function public.store_akta_profile(bigint, bigint, text, jsonb, numeric, jsonb, jsonb, text, bigint) from public, anon, authenticated;
revoke execute on function public.remove_akta_profile(bigint, text, bigint) from public, anon, authenticated;

grant execute on function public.begin_akta_request(bigint, bigint, numeric, numeric, timestamptz, timestamptz) to service_role;
grant execute on function public.fail_akta_request(bigint) to service_role;
grant execute on function public.ensure_industry(text) to service_role;
grant execute on function public.store_akta_profile(bigint, bigint, text, jsonb, numeric, jsonb, jsonb, text, bigint) to service_role;
grant execute on function public.remove_akta_profile(bigint, text, bigint) to service_role;

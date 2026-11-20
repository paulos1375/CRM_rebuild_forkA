-- CRM schema, version 1. Keys and allowed values come from spec/01-data-dictionary.md.
--
-- Access model: the app talks to the database from the server only, with the
-- secret key (role service_role). Row-level security is on for every table and
-- there are no policies, so anon and authenticated can read and write nothing.
-- As defense in depth their table privileges are revoked as well.
--
-- Stage gates (spec/02) live in the application, not here, because they depend
-- on the move being made. This file only enforces rules that are always true.

-- ---------------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------------

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- A contact can only be linked to an opportunity of its own company at the
-- time the link is made (spec/01, relations). Checked on insert only: later
-- company moves leave existing links in place on purpose.
create function public.check_link_same_company()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  contact_company bigint;
  opportunity_company bigint;
begin
  select company_id into contact_company from public.contacts where id = new.contact_id;
  select company_id into opportunity_company from public.opportunities where id = new.opportunity_id;
  if contact_company is distinct from opportunity_company then
    raise exception 'A contact can only be linked to an opportunity of its own company'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Users and propositions
-- ---------------------------------------------------------------------------

create table public.app_users (
  id bigint generated always as identity primary key,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 200),
  initials text not null check (char_length(initials) = 2),
  created_at timestamptz not null default now()
);

create table public.propositions (
  id bigint generated always as identity primary key,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 200),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Companies
-- ---------------------------------------------------------------------------

create table public.companies (
  id bigint generated always as identity primary key,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 200),
  website text,
  industry text,
  size text check (size in ('1_10', '11_50', '51_200', '201_1000', '1000_plus')),
  country text,
  city text,
  relationship text not null default 'prospect' check (relationship in ('prospect', 'customer')),
  owner_id bigint not null references public.app_users (id),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  created_by bigint references public.app_users (id),
  updated_at timestamptz not null default now()
);

create index companies_owner_id_idx on public.companies (owner_id);
create index companies_created_by_idx on public.companies (created_by);
-- Duplicate warning: same name, ignoring case and surrounding spaces.
create index companies_name_lower_idx on public.companies (lower(btrim(name)));
create trigger companies_set_updated_at before update on public.companies
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Contacts
-- ---------------------------------------------------------------------------

create table public.contacts (
  id bigint generated always as identity primary key,
  first_name text not null check (first_name = btrim(first_name) and char_length(first_name) between 1 and 200),
  last_name text not null check (last_name = btrim(last_name) and char_length(last_name) between 1 and 200),
  email text check (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  phone text,
  job_title text,
  company_id bigint references public.companies (id),
  owner_id bigint not null references public.app_users (id),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  created_by bigint references public.app_users (id),
  updated_at timestamptz not null default now()
);

create index contacts_company_id_idx on public.contacts (company_id);
create index contacts_owner_id_idx on public.contacts (owner_id);
create index contacts_created_by_idx on public.contacts (created_by);
-- Duplicate warning: same email, ignoring case.
create index contacts_email_lower_idx on public.contacts (lower(email)) where email is not null;
create trigger contacts_set_updated_at before update on public.contacts
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Opportunities
-- ---------------------------------------------------------------------------

create table public.opportunities (
  id bigint generated always as identity primary key,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 200),
  company_id bigint not null references public.companies (id),
  owner_id bigint not null references public.app_users (id),
  stage text not null default 'new'
    check (stage in ('new', 'qualified', 'proposal', 'negotiation', 'won', 'lost')),
  priority text not null default 'medium' check (priority in ('high', 'medium', 'low')),
  deal_value numeric(14, 2) check (deal_value >= 0),
  expected_close_date date,
  project_start_date date,
  project_end_date date,
  win_percentage smallint check (win_percentage between 0 and 100),
  closing_reason text check (closing_reason in (
    -- won_reason
    'price', 'relationship', 'expertise_or_references', 'speed', 'solution_fit',
    -- lost_reason (price is shared)
    'competitor', 'no_budget', 'stalled_or_no_decision', 'timing', 'not_a_fit',
    'other'
  )),
  closing_note text,
  closed_date date,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  created_by bigint references public.app_users (id),
  updated_at timestamptz not null default now(),

  -- The end date is not before the start date.
  constraint opportunities_project_dates_check
    check (project_end_date is null or project_start_date is null or project_end_date >= project_start_date),
  -- A note is required when the closing reason is "other".
  constraint opportunities_closing_note_check
    check (closing_reason is distinct from 'other' or nullif(btrim(closing_note), '') is not null),
  -- A closed date exists exactly when the opportunity is closed.
  constraint opportunities_closed_date_check
    check ((stage in ('won', 'lost')) = (closed_date is not null)),
  -- A won opportunity can only carry a won reason, a lost one a lost reason.
  constraint opportunities_won_reason_check
    check (stage <> 'won' or closing_reason is null
      or closing_reason in ('price', 'relationship', 'expertise_or_references', 'speed', 'solution_fit', 'other')),
  constraint opportunities_lost_reason_check
    check (stage <> 'lost' or closing_reason is null
      or closing_reason in ('price', 'competitor', 'no_budget', 'stalled_or_no_decision', 'timing', 'not_a_fit', 'other'))
);

create index opportunities_company_id_idx on public.opportunities (company_id);
create index opportunities_owner_id_idx on public.opportunities (owner_id);
create index opportunities_created_by_idx on public.opportunities (created_by);
create index opportunities_stage_idx on public.opportunities (stage) where not archived;
create trigger opportunities_set_updated_at before update on public.opportunities
  for each row execute function public.set_updated_at();

-- Opportunity to proposition, many to many.
create table public.opportunity_propositions (
  opportunity_id bigint not null references public.opportunities (id),
  proposition_id bigint not null references public.propositions (id),
  primary key (opportunity_id, proposition_id)
);

create index opportunity_propositions_proposition_id_idx
  on public.opportunity_propositions (proposition_id);

-- At most one open next action per opportunity. Completed and removed ones
-- live on in the timeline.
create table public.next_actions (
  id bigint generated always as identity primary key,
  opportunity_id bigint not null unique references public.opportunities (id),
  type text not null check (type in (
    'call_decision_maker', 'schedule_meeting', 'send_proposal', 'follow_up',
    'prepare_for_meeting', 'other'
  )),
  due_date date not null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint next_actions_note_check
    check (type <> 'other' or nullif(btrim(note), '') is not null)
);

create trigger next_actions_set_updated_at before update on public.next_actions
  for each row execute function public.set_updated_at();

-- Opportunity contact link. One role per link, and a pair exists at most once.
-- Links are history and are never removed automatically.
create table public.opportunity_contacts (
  id bigint generated always as identity primary key,
  opportunity_id bigint not null references public.opportunities (id),
  contact_id bigint not null references public.contacts (id),
  role text not null check (role in (
    'decision_maker', 'influencer', 'champion', 'budget_holder', 'user', 'other'
  )),
  created_at timestamptz not null default now(),
  unique (opportunity_id, contact_id)
);

create index opportunity_contacts_contact_id_idx on public.opportunity_contacts (contact_id);
create trigger opportunity_contacts_check_company before insert on public.opportunity_contacts
  for each row execute function public.check_link_same_company();

-- ---------------------------------------------------------------------------
-- Notes and timeline
-- ---------------------------------------------------------------------------

-- A note belongs to exactly one company, contact or opportunity.
create table public.notes (
  id bigint generated always as identity primary key,
  company_id bigint references public.companies (id),
  contact_id bigint references public.contacts (id),
  opportunity_id bigint references public.opportunities (id),
  text text not null check (nullif(btrim(text), '') is not null),
  author_id bigint not null references public.app_users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notes_one_record_check
    check (num_nonnulls(company_id, contact_id, opportunity_id) = 1)
);

create index notes_company_id_idx on public.notes (company_id) where company_id is not null;
create index notes_contact_id_idx on public.notes (contact_id) where contact_id is not null;
create index notes_opportunity_id_idx on public.notes (opportunity_id) where opportunity_id is not null;
create index notes_author_id_idx on public.notes (author_id);
create trigger notes_set_updated_at before update on public.notes
  for each row execute function public.set_updated_at();

-- A timeline entry belongs to exactly one company, contact or opportunity.
-- An entry of type note points at its note and takes its text from there, so
-- an edited note never leaves a stale copy. Every other entry carries its own
-- detail text.
create table public.timeline_entries (
  id bigint generated always as identity primary key,
  company_id bigint references public.companies (id),
  contact_id bigint references public.contacts (id),
  opportunity_id bigint references public.opportunities (id),
  entry_type text not null check (entry_type in (
    'note', 'next_action_completed', 'next_action_removed', 'created',
    'stage_changed', 'owner_changed', 'deal_value_changed', 'next_action_changed',
    'reopened', 'relationship_promoted', 'company_changed', 'archived', 'restored'
  )),
  detail text,
  note_id bigint references public.notes (id) on delete cascade,
  actor_id bigint references public.app_users (id),
  created_at timestamptz not null default now(),
  constraint timeline_entries_one_record_check
    check (num_nonnulls(company_id, contact_id, opportunity_id) = 1),
  constraint timeline_entries_note_check
    check ((entry_type = 'note') = (note_id is not null))
);

-- Newest first per record, which also gives last_activity.
create index timeline_entries_company_idx
  on public.timeline_entries (company_id, created_at desc) where company_id is not null;
create index timeline_entries_contact_idx
  on public.timeline_entries (contact_id, created_at desc) where contact_id is not null;
create index timeline_entries_opportunity_idx
  on public.timeline_entries (opportunity_id, created_at desc) where opportunity_id is not null;
create index timeline_entries_note_id_idx on public.timeline_entries (note_id) where note_id is not null;
create index timeline_entries_actor_id_idx on public.timeline_entries (actor_id);

-- ---------------------------------------------------------------------------
-- Security: RLS on everywhere, no policies, privileges for service_role only
-- ---------------------------------------------------------------------------

alter table public.app_users enable row level security;
alter table public.propositions enable row level security;
alter table public.companies enable row level security;
alter table public.contacts enable row level security;
alter table public.opportunities enable row level security;
alter table public.opportunity_propositions enable row level security;
alter table public.next_actions enable row level security;
alter table public.opportunity_contacts enable row level security;
alter table public.notes enable row level security;
alter table public.timeline_entries enable row level security;

-- The trigger functions are not meant to be called through the API.
revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.check_link_same_company() from public, anon, authenticated;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Future objects created by the postgres role follow the same rule.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges for role postgres in schema public grant all on tables to service_role;
alter default privileges for role postgres in schema public grant all on sequences to service_role;

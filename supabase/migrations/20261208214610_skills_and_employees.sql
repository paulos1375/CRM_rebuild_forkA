-- Skills, technologies, employees and their levels (spec/09, spec/08 Employee).
--
-- Items are skills or technologies in one list. An employee has a level from 1 to 4 per
-- item; level 0 is the absence of a row. Row level security is on and there are no policies,
-- like every other table: only the server's secret key reaches the data.

create table public.items (
  id bigint generated always as identity primary key,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 200),
  kind text not null check (kind in ('skill', 'technology')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Unique across both kinds, active or not, ignoring case and surrounding spaces.
create unique index items_name_unique_idx on public.items (lower(btrim(name)));

create table public.employees (
  id bigint generated always as identity primary key,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 200),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.employee_levels (
  employee_id bigint not null references public.employees (id),
  item_id bigint not null references public.items (id),
  level smallint not null check (level between 1 and 4),
  primary key (employee_id, item_id)
);

-- The primary key covers lookups by employee. Lookups by item (who has this skill) need this one.
create index employee_levels_item_id_idx on public.employee_levels (item_id);

-- The kind of an item is fixed after creation, because requirements depend on it.
create function public.keep_item_kind() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kind is distinct from old.kind then
    raise exception 'The kind of an item cannot be changed' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger items_keep_kind before update on public.items
  for each row execute function public.keep_item_kind();

revoke execute on function public.keep_item_kind() from public, anon, authenticated;

alter table public.items enable row level security;
alter table public.employees enable row level security;
alter table public.employee_levels enable row level security;

-- Starting values (spec/09, Provisional lists), maintained in Settings afterwards.
insert into public.items (name, kind) values
  ('Business analysis', 'skill'),
  ('Digital transformation', 'skill'),
  ('Software development', 'skill'),
  ('AI-driven development', 'skill'),
  ('Architecture', 'skill'),
  ('Testing', 'skill'),
  ('Cloud and infrastructure', 'skill'),
  ('Security', 'skill'),
  ('Project management', 'skill'),
  ('UX design', 'skill'),
  ('Azure', 'technology'),
  ('AWS', 'technology'),
  ('Google Cloud Platform', 'technology'),
  ('OutSystems', 'technology'),
  ('Mendix', 'technology');

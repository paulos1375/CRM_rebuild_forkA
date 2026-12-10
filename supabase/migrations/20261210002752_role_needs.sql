-- Role needs (spec/11 rules 7 to 9, spec/09): what a project needs staffed, and who fills it.
--
-- Same approach as the project functions: the application decides what is allowed and which timeline
-- entries belong to the change (src/lib/domain/staffing.ts), and these functions store the plan in one
-- transaction. They run as the caller (security invoker), are executable by service_role only, and raise
-- a code as the exception message when a guard fails, because the state can change between reading
-- and writing. Every function locks the project first and only accepts an active one.

create table public.role_needs (
  id bigint generated always as identity primary key,
  project_id bigint not null references public.projects (id),
  -- A share of an FTE for the whole delivery period, in steps of 0.2.
  fte numeric(2, 1) not null default 1.0 check (fte in (0.2, 0.4, 0.6, 0.8, 1.0)),
  employee_id bigint references public.employees (id),
  created_at timestamptz not null default now()
);

create index role_needs_project_id_idx on public.role_needs (project_id);
create index role_needs_employee_id_idx on public.role_needs (employee_id) where employee_id is not null;

create table public.role_need_items (
  role_need_id bigint not null references public.role_needs (id) on delete cascade,
  item_id bigint not null references public.items (id),
  minimum smallint not null default 1 check (minimum between 1 and 4),
  primary key (role_need_id, item_id)
);

create index role_need_items_item_id_idx on public.role_need_items (item_id);

alter table public.role_needs enable row level security;
alter table public.role_need_items enable row level security;

-- Replaces the items of a role need with p_items: [{ item_id, minimum }].
create function public.set_role_need_items(p_role_need_id bigint, p_items jsonb)
returns void
language plpgsql
set search_path = ''
as $$
begin
  delete from public.role_need_items where role_need_id = p_role_need_id;
  insert into public.role_need_items (role_need_id, item_id, minimum)
  select p_role_need_id, i.item_id, i.minimum
  from jsonb_to_recordset(coalesce(p_items, '[]'::jsonb)) as i(item_id bigint, minimum smallint);
end;
$$;

-- Adds a role need to an active project. Returns its id.
create function public.add_role_need(p_project_id bigint, p_fte numeric, p_items jsonb, p_actor bigint, p_entries jsonb default '[]'::jsonb)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_id bigint;
begin
  perform public.lock_project(p_project_id, array['active']);
  insert into public.role_needs (project_id, fte) values (p_project_id, p_fte) returning id into v_id;
  perform public.set_role_need_items(v_id, p_items);
  perform public.add_project_entries(p_project_id, p_entries, p_actor);
  return v_id;
end;
$$;

-- Changes a role need of an active project. A null p_fte leaves the share as it is; p_items replaces the
-- items when it is not null. The employee stays on the role need even if they no longer qualify; that
-- shows as a warning and never blocks (spec/11 rule 9).
create function public.update_role_need(
  p_project_id bigint,
  p_role_need_id bigint,
  p_fte numeric,
  p_items jsonb,
  p_actor bigint,
  p_entries jsonb default '[]'::jsonb
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform public.lock_project(p_project_id, array['active']);
  perform 1 from public.role_needs where id = p_role_need_id and project_id = p_project_id for update;
  if not found then
    raise exception 'role_need_not_found' using errcode = 'no_data_found';
  end if;
  if p_fte is not null then
    update public.role_needs set fte = p_fte where id = p_role_need_id;
  end if;
  if p_items is not null then
    perform public.set_role_need_items(p_role_need_id, p_items);
  end if;
  perform public.add_project_entries(p_project_id, p_entries, p_actor);
end;
$$;

-- Removes a role need of an active project.
create function public.remove_role_need(p_project_id bigint, p_role_need_id bigint, p_actor bigint, p_entries jsonb default '[]'::jsonb)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform public.lock_project(p_project_id, array['active']);
  perform 1 from public.role_needs where id = p_role_need_id and project_id = p_project_id for update;
  if not found then
    raise exception 'role_need_not_found' using errcode = 'no_data_found';
  end if;
  delete from public.role_need_items where role_need_id = p_role_need_id;
  delete from public.role_needs where id = p_role_need_id;
  perform public.add_project_entries(p_project_id, p_entries, p_actor);
end;
$$;

-- Fills a role need with an employee, or empties it with a null p_employee_id. p_expected_employee_id is
-- the employee the application saw when it planned the change; if the role need has a different one by
-- now, the change is refused with role_need_changed.
create function public.set_role_need_employee(
  p_project_id bigint,
  p_role_need_id bigint,
  p_employee_id bigint,
  p_expected_employee_id bigint,
  p_actor bigint,
  p_entries jsonb default '[]'::jsonb
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_current bigint;
begin
  perform public.lock_project(p_project_id, array['active']);
  select employee_id into v_current from public.role_needs where id = p_role_need_id and project_id = p_project_id for update;
  if not found then
    raise exception 'role_need_not_found' using errcode = 'no_data_found';
  end if;
  if v_current is distinct from p_expected_employee_id then
    raise exception 'role_need_changed';
  end if;
  update public.role_needs set employee_id = p_employee_id where id = p_role_need_id;
  perform public.add_project_entries(p_project_id, p_entries, p_actor);
end;
$$;

revoke execute on function public.set_role_need_items(bigint, jsonb) from public, anon, authenticated;
revoke execute on function public.add_role_need(bigint, numeric, jsonb, bigint, jsonb) from public, anon, authenticated;
revoke execute on function public.update_role_need(bigint, bigint, numeric, jsonb, bigint, jsonb) from public, anon, authenticated;
revoke execute on function public.remove_role_need(bigint, bigint, bigint, jsonb) from public, anon, authenticated;
revoke execute on function public.set_role_need_employee(bigint, bigint, bigint, bigint, bigint, jsonb) from public, anon, authenticated;

grant execute on function public.set_role_need_items(bigint, jsonb) to service_role;
grant execute on function public.add_role_need(bigint, numeric, jsonb, bigint, jsonb) to service_role;
grant execute on function public.update_role_need(bigint, bigint, numeric, jsonb, bigint, jsonb) to service_role;
grant execute on function public.remove_role_need(bigint, bigint, bigint, jsonb) to service_role;
grant execute on function public.set_role_need_employee(bigint, bigint, bigint, bigint, bigint, jsonb) to service_role;

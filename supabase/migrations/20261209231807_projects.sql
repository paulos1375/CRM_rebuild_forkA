-- Projects (spec/11): the work that follows a win, external or internal.
--
-- Same approach as the other write functions: the application decides what is allowed and which
-- timeline entries belong to the change (pure functions in src/lib/domain/projects.ts), and these
-- functions store the plan in one transaction. They run as the caller (security invoker) and are
-- executable by service_role only. A guard that fails raises an exception whose message is a code the
-- application maps to a message, because the state can change between reading and writing.

create table public.projects (
  id bigint generated always as identity primary key,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 200),
  kind text not null check (kind in ('external', 'internal')),
  -- A project created by a win has its opportunity. External projects created by hand have none.
  opportunity_id bigint references public.opportunities (id),
  company_id bigint references public.companies (id),
  lead_id bigint not null references public.app_users (id),
  start_date date not null,
  end_date date not null,
  status text not null default 'active' check (status in ('active', 'suspended', 'completed', 'cancelled')),
  status_reason text check (char_length(status_reason) between 1 and 5000),
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  constraint projects_dates_check check (end_date >= start_date),
  -- An internal project has no company and no opportunity, an external one has a company.
  constraint projects_kind_fields_check check (
    (kind = 'internal' and company_id is null and opportunity_id is null)
    or (kind = 'external' and company_id is not null)
  ),
  -- Suspended and cancelled projects say why. Completed and cancelled ones have ended.
  constraint projects_reason_check check ((status in ('suspended', 'cancelled')) = (status_reason is not null)),
  constraint projects_ended_check check ((status in ('completed', 'cancelled')) = (ended_at is not null))
);

-- At most one project per opportunity.
create unique index projects_opportunity_id_key on public.projects (opportunity_id) where opportunity_id is not null;
create index projects_company_id_idx on public.projects (company_id) where company_id is not null;
create index projects_lead_id_idx on public.projects (lead_id);
create index projects_status_idx on public.projects (status);

-- A timeline entry may belong to a project. An entry of a project with an opportunity also carries the
-- opportunity, so it shows on both timelines. An entry of a project with no opportunity belongs to the
-- project alone.
alter table public.timeline_entries add column project_id bigint references public.projects (id);
create index timeline_entries_project_idx on public.timeline_entries (project_id, created_at desc) where project_id is not null;

alter table public.timeline_entries drop constraint timeline_entries_one_record_check;
alter table public.timeline_entries add constraint timeline_entries_one_record_check check (
  num_nonnulls(company_id, contact_id, opportunity_id) = 1
  or (num_nonnulls(company_id, contact_id, opportunity_id) = 0 and project_id is not null)
);

alter table public.timeline_entries drop constraint timeline_entries_entry_type_check;
alter table public.timeline_entries add constraint timeline_entries_entry_type_check check (entry_type in (
  'note', 'next_action_completed', 'next_action_removed', 'created',
  'stage_changed', 'owner_changed', 'deal_value_changed', 'next_action_changed',
  'reopened', 'relationship_promoted', 'company_changed', 'archived', 'restored',
  'delivery_dates_set', 'staffing_changed', 'process_started', 'process_stage_completed',
  'process_completed', 'process_cancelled', 'process_escalated', 'task_added', 'task_done',
  'task_skipped', 'task_reassigned', 'task_due_date_changed', 'process_owner_changed',
  'project_created', 'project_completed', 'project_suspended', 'project_resumed',
  'project_cancelled', 'project_dates_changed'
));

alter table public.projects enable row level security;

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

-- Writes entries ({ entry_type, detail }) on the timeline of a project, and on its opportunity's timeline.
create function public.add_project_entries(p_project_id bigint, p_entries jsonb, p_actor bigint)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_opportunity bigint;
  v_entry jsonb;
begin
  select opportunity_id into v_opportunity from public.projects where id = p_project_id;
  for v_entry in select * from jsonb_array_elements(coalesce(p_entries, '[]'::jsonb)) loop
    insert into public.timeline_entries (opportunity_id, project_id, entry_type, detail, actor_id)
    values (v_opportunity, p_project_id, v_entry ->> 'entry_type', v_entry ->> 'detail', p_actor);
  end loop;
end;
$$;

-- Locks a project that has one of the given statuses. Raises project_not_found or project_wrong_status.
create function public.lock_project(p_project_id bigint, p_statuses text[])
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_status text;
begin
  select status into v_status from public.projects where id = p_project_id for update;
  if not found then
    raise exception 'project_not_found' using errcode = 'no_data_found';
  end if;
  if not (v_status = any (p_statuses)) then
    raise exception 'project_wrong_status';
  end if;
end;
$$;

-- Creates an internal project, or an external one for a company with no opportunity. Returns its id.
create function public.create_project(
  p_kind text,
  p_name text,
  p_company_id bigint,
  p_lead_id bigint,
  p_start date,
  p_end date,
  p_actor bigint,
  p_entries jsonb default '[]'::jsonb
)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_id bigint;
begin
  insert into public.projects (name, kind, company_id, lead_id, start_date, end_date)
  values (p_name, p_kind, p_company_id, p_lead_id, p_start, p_end)
  returning id into v_id;
  perform public.add_project_entries(v_id, p_entries, p_actor);
  return v_id;
end;
$$;

-- Changes the delivery period of an active project.
create function public.update_project_dates(p_project_id bigint, p_start date, p_end date, p_actor bigint, p_entries jsonb default '[]'::jsonb)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform public.lock_project(p_project_id, array['active']);
  update public.projects set start_date = p_start, end_date = p_end where id = p_project_id;
  perform public.add_project_entries(p_project_id, p_entries, p_actor);
end;
$$;

-- Renames a project and changes its lead. Only the keys present in p_fields (name, lead_id) are changed.
create function public.update_project(p_project_id bigint, p_fields jsonb)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform public.lock_project(p_project_id, array['active', 'suspended']);
  update public.projects set
    name = case when p_fields ? 'name' then p_fields ->> 'name' else name end,
    lead_id = case when p_fields ? 'lead_id' then (p_fields ->> 'lead_id')::bigint else lead_id end
  where id = p_project_id;
end;
$$;

-- Moves a project from one status to another. The application has checked the transition, this
-- checks that the project is still in the status it was read in, and that a project with an
-- opportunity only resumes while that opportunity is Won.
create function public.change_project_status(
  p_project_id bigint,
  p_from text,
  p_to text,
  p_reason text,
  p_actor bigint,
  p_entries jsonb default '[]'::jsonb
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_opportunity bigint;
  v_stage text;
begin
  perform public.lock_project(p_project_id, array[p_from]);
  if p_to = 'active' then
    select opportunity_id into v_opportunity from public.projects where id = p_project_id;
    if v_opportunity is not null then
      select stage into v_stage from public.opportunities where id = v_opportunity;
      if v_stage is distinct from 'won' then
        raise exception 'opportunity_not_won';
      end if;
    end if;
  end if;
  update public.projects set
    status = p_to,
    status_reason = case when p_to in ('suspended', 'cancelled') then p_reason else null end,
    ended_at = case when p_to in ('completed', 'cancelled') then now() else null end
  where id = p_project_id;
  perform public.add_project_entries(p_project_id, p_entries, p_actor);
end;
$$;

-- A stage change of an opportunity, with what it does to its processes and its project, in one
-- transaction. This replaces the function of the processes migration with the same arguments.
--   p_start:  { owner_id, new_customer, template_version, tasks: [...], entry: { entry_type, detail },
--               project_created_detail, project_resumed_detail }
--             starts a project start process, and creates the project of the opportunity or, when the
--             project exists and is suspended, makes it active again (the opportunity is won).
--   p_cancel: { reason, detail, project_detail }
--             cancels the running process, if any, and suspends an active project (the opportunity
--             left Won).
-- The rest is as apply_opportunity_update.
create or replace function public.apply_opportunity_stage_change(
  p_opportunity_id bigint,
  p_fields jsonb default '{}'::jsonb,
  p_propositions bigint[] default null,
  p_timeline jsonb default '[]'::jsonb,
  p_promote_company boolean default false,
  p_actor bigint default null,
  p_start jsonb default null,
  p_cancel jsonb default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_process bigint;
  v_project bigint;
  v_opportunity public.opportunities%rowtype;
begin
  perform public.apply_opportunity_update(
    p_opportunity_id := p_opportunity_id,
    p_fields := p_fields,
    p_propositions := p_propositions,
    p_timeline := p_timeline,
    p_promote_company := p_promote_company,
    p_actor := p_actor
  );

  if p_cancel is not null then
    update public.processes
    set status = 'cancelled', ended_at = now(), cancel_reason = p_cancel ->> 'reason'
    where opportunity_id = p_opportunity_id and status = 'running'
    returning id into v_process;
    if found then
      perform public.add_process_entries(
        v_process,
        jsonb_build_array(jsonb_build_object('entry_type', 'process_cancelled', 'detail', p_cancel ->> 'detail')),
        p_actor
      );
    end if;

    update public.projects
    set status = 'suspended', status_reason = p_cancel ->> 'reason'
    where opportunity_id = p_opportunity_id and status = 'active'
    returning id into v_project;
    if found then
      perform public.add_project_entries(
        v_project,
        jsonb_build_array(jsonb_build_object('entry_type', 'project_suspended', 'detail', p_cancel ->> 'project_detail')),
        p_actor
      );
    end if;
  end if;

  if p_start is not null then
    insert into public.processes (opportunity_id, new_customer, owner_id, template_version)
    values (
      p_opportunity_id,
      (p_start ->> 'new_customer')::boolean,
      (p_start ->> 'owner_id')::bigint,
      (p_start ->> 'template_version')::smallint
    )
    returning id into v_process;

    insert into public.process_tasks (process_id, stage, template_key, title, mandatory, assignee_id, due_date)
    select v_process, t.stage, t.template_key, t.title, t.mandatory, t.assignee_id, t.due_date
    from jsonb_to_recordset(p_start -> 'tasks') as t(
      template_key text, stage text, title text, mandatory boolean, assignee_id bigint, due_date date
    );

    perform public.add_process_entries(v_process, jsonb_build_array(p_start -> 'entry'), p_actor);

    -- The project: a suspended one comes back, a missing one is created from the opportunity.
    update public.projects
    set status = 'active', status_reason = null
    where opportunity_id = p_opportunity_id and status = 'suspended'
    returning id into v_project;
    if found then
      perform public.add_project_entries(
        v_project,
        jsonb_build_array(jsonb_build_object('entry_type', 'project_resumed', 'detail', p_start ->> 'project_resumed_detail')),
        p_actor
      );
    elsif not exists (select 1 from public.projects where opportunity_id = p_opportunity_id) then
      select * into v_opportunity from public.opportunities where id = p_opportunity_id;
      insert into public.projects (name, kind, opportunity_id, company_id, lead_id, start_date, end_date)
      values (
        v_opportunity.name, 'external', p_opportunity_id, v_opportunity.company_id, v_opportunity.owner_id,
        v_opportunity.project_start_date, v_opportunity.project_end_date
      )
      returning id into v_project;
      perform public.add_project_entries(
        v_project,
        jsonb_build_array(jsonb_build_object('entry_type', 'project_created', 'detail', p_start ->> 'project_created_detail')),
        p_actor
      );
    end if;
  end if;
end;
$$;

-- Opportunities that were won before projects existed get their project now.
with created as (
  insert into public.projects (name, kind, opportunity_id, company_id, lead_id, start_date, end_date)
  select o.name, 'external', o.id, o.company_id, o.owner_id, o.project_start_date, o.project_end_date
  from public.opportunities o
  where o.stage = 'won'
    and o.project_start_date is not null
    and o.project_end_date is not null
    and not exists (select 1 from public.projects p where p.opportunity_id = o.id)
  returning id, opportunity_id, name
)
insert into public.timeline_entries (opportunity_id, project_id, entry_type, detail)
select opportunity_id, id, 'project_created', format('Project created: "%s"', name) from created;

revoke execute on function public.add_project_entries(bigint, jsonb, bigint) from public, anon, authenticated;
revoke execute on function public.lock_project(bigint, text[]) from public, anon, authenticated;
revoke execute on function public.create_project(text, text, bigint, bigint, date, date, bigint, jsonb) from public, anon, authenticated;
revoke execute on function public.update_project_dates(bigint, date, date, bigint, jsonb) from public, anon, authenticated;
revoke execute on function public.update_project(bigint, jsonb) from public, anon, authenticated;
revoke execute on function public.change_project_status(bigint, text, text, text, bigint, jsonb) from public, anon, authenticated;

grant execute on function public.add_project_entries(bigint, jsonb, bigint) to service_role;
grant execute on function public.lock_project(bigint, text[]) to service_role;
grant execute on function public.create_project(text, text, bigint, bigint, date, date, bigint, jsonb) to service_role;
grant execute on function public.update_project_dates(bigint, date, date, bigint, jsonb) to service_role;
grant execute on function public.update_project(bigint, jsonb) to service_role;
grant execute on function public.change_project_status(bigint, text, text, text, bigint, jsonb) to service_role;

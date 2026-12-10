-- Process types (spec/10): proposal review and lost deal follow-up next to project start.
--
-- The processes table already has a type and one running process per type and opportunity. This adds the
-- two types and their stages, the independent review mark on a task, the functions that start a process
-- of any type (by a stage change, or by hand) and cancel it, and the guard that the owner of a process
-- never does its independent review (rule 6). Same approach as the other write functions: the application
-- plans, these functions store the plan in one transaction, run as the caller, are executable by
-- service_role only, and raise a code as the exception message when a guard fails.

-- 1. Types and stages -------------------------------------------------------------------------------

alter table public.processes drop constraint processes_type_check;
alter table public.processes add constraint processes_type_check
  check (type in ('project_start', 'proposal_review', 'lost_deal_followup'));

-- A stage belongs to one type.
alter table public.processes drop constraint processes_stage_check;
alter table public.processes add constraint processes_stage_check check (
  (type = 'project_start' and stage in ('kickoff', 'scheduling', 'start'))
  or (type = 'proposal_review' and stage in ('prepare', 'review', 'send'))
  or (type = 'lost_deal_followup' and stage in ('debrief', 'stay_in_touch'))
);

alter table public.process_tasks drop constraint process_tasks_stage_check;
alter table public.process_tasks add constraint process_tasks_stage_check
  check (stage in ('kickoff', 'scheduling', 'start', 'prepare', 'review', 'send', 'debrief', 'stay_in_touch'));

-- 2. The independent review (rule 6) ---------------------------------------------------------------

alter table public.process_tasks add column independent_review boolean not null default false;

-- The assignee of an independent review is never the owner of the process, whichever way either changes.
create function public.guard_independent_review_task()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.independent_review
     and new.assignee_id = (select owner_id from public.processes where id = new.process_id) then
    raise exception 'review_by_owner';
  end if;
  return new;
end;
$$;

create trigger process_tasks_independent_review
  before insert or update of assignee_id on public.process_tasks
  for each row execute function public.guard_independent_review_task();

create function public.guard_independent_review_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.process_tasks
    where process_id = new.id and independent_review and status = 'open' and assignee_id = new.owner_id
  ) then
    raise exception 'review_by_owner';
  end if;
  return new;
end;
$$;

create trigger processes_independent_review_owner
  before update of owner_id on public.processes
  for each row execute function public.guard_independent_review_owner();

-- 3. Starting a process of any type ----------------------------------------------------------------

-- Stores a started process: the row, its tasks and the "started" entry. Returns its id.
--   p_start: { owner_id, new_customer, template_version, tasks: [...], entry: { entry_type, detail } }
create function public.create_process(p_opportunity_id bigint, p_type text, p_start jsonb, p_actor bigint)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_process bigint;
begin
  insert into public.processes (opportunity_id, type, stage, new_customer, owner_id, template_version)
  values (
    p_opportunity_id,
    p_type,
    case p_type
      when 'project_start' then 'kickoff'
      when 'proposal_review' then 'prepare'
      when 'lost_deal_followup' then 'debrief'
    end,
    (p_start ->> 'new_customer')::boolean,
    (p_start ->> 'owner_id')::bigint,
    (p_start ->> 'template_version')::smallint
  )
  returning id into v_process;

  insert into public.process_tasks (process_id, stage, template_key, title, mandatory, assignee_id, due_date, independent_review)
  select v_process, t.stage, t.template_key, t.title, t.mandatory, t.assignee_id, t.due_date, coalesce(t.independent_review, false)
  from jsonb_to_recordset(p_start -> 'tasks') as t(
    template_key text, stage text, title text, mandatory boolean, assignee_id bigint, due_date date, independent_review boolean
  );

  perform public.add_process_entries(v_process, jsonb_build_array(p_start -> 'entry'), p_actor);
  return v_process;
end;
$$;

-- Starts a process of a manual type (rule 4) on an open opportunity.
create function public.start_manual_process(p_opportunity_id bigint, p_type text, p_start jsonb, p_actor bigint)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_opportunity public.opportunities%rowtype;
begin
  if p_type <> 'proposal_review' then
    raise exception 'invalid';
  end if;
  -- The lock keeps a stage change and a start from passing each other.
  select * into v_opportunity from public.opportunities where id = p_opportunity_id for update;
  if not found or v_opportunity.archived or v_opportunity.stage not in ('new', 'qualified', 'proposal', 'negotiation') then
    raise exception 'opportunity_not_open';
  end if;
  if exists (select 1 from public.processes where opportunity_id = p_opportunity_id and type = p_type and status = 'running') then
    raise exception 'process_running';
  end if;
  perform public.create_process(p_opportunity_id, p_type, p_start, p_actor);
end;
$$;

-- 4. A stage change with what it does to the processes of every type -------------------------------

drop function public.apply_opportunity_stage_change(bigint, jsonb, bigint[], jsonb, boolean, bigint, jsonb, jsonb);

-- A stage change of an opportunity, with what it does to its processes, in one transaction.
--   p_start:            { owner_id, new_customer, template_version, tasks, entry, project_* } starts a project
--                       start process and the project that goes with it (the opportunity is won).
--   p_cancel:           { reason, detail, project_detail } cancels the running project start and suspends the
--                       project (the opportunity left Won).
--   p_start_processes:  [{ type, owner_id, new_customer, template_version, tasks, entry }] starts processes of
--                       the other types (lost deal follow-up when the opportunity is lost).
--   p_cancel_processes: [{ type, reason, detail }] cancels the running process of each type (the opportunity
--                       left Lost).
-- The rest is as apply_opportunity_update.
create function public.apply_opportunity_stage_change(
  p_opportunity_id bigint,
  p_fields jsonb default '{}'::jsonb,
  p_propositions bigint[] default null,
  p_timeline jsonb default '[]'::jsonb,
  p_promote_company boolean default false,
  p_actor bigint default null,
  p_start jsonb default null,
  p_cancel jsonb default null,
  p_start_processes jsonb default null,
  p_cancel_processes jsonb default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_process bigint;
  v_project bigint;
  v_opportunity public.opportunities%rowtype;
  v_item jsonb;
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
    where opportunity_id = p_opportunity_id and type = 'project_start' and status = 'running'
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

  if p_cancel_processes is not null then
    for v_item in select * from jsonb_array_elements(p_cancel_processes) loop
      update public.processes
      set status = 'cancelled', ended_at = now(), cancel_reason = v_item ->> 'reason'
      where opportunity_id = p_opportunity_id and type = v_item ->> 'type' and status = 'running'
      returning id into v_process;
      if found then
        perform public.add_process_entries(
          v_process,
          jsonb_build_array(jsonb_build_object('entry_type', 'process_cancelled', 'detail', v_item ->> 'detail')),
          p_actor
        );
      end if;
    end loop;
  end if;

  if p_start is not null then
    perform public.create_process(p_opportunity_id, 'project_start', p_start, p_actor);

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

  if p_start_processes is not null then
    for v_item in select * from jsonb_array_elements(p_start_processes) loop
      perform public.create_process(p_opportunity_id, v_item ->> 'type', v_item, p_actor);
    end loop;
  end if;
end;
$$;

-- 5. Access ----------------------------------------------------------------------------------------

revoke execute on function public.guard_independent_review_task() from public, anon, authenticated;
revoke execute on function public.guard_independent_review_owner() from public, anon, authenticated;
revoke execute on function public.create_process(bigint, text, jsonb, bigint) from public, anon, authenticated;
revoke execute on function public.start_manual_process(bigint, text, jsonb, bigint) from public, anon, authenticated;
revoke execute on function public.apply_opportunity_stage_change(bigint, jsonb, bigint[], jsonb, boolean, bigint, jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;

grant execute on function public.create_process(bigint, text, jsonb, bigint) to service_role;
grant execute on function public.start_manual_process(bigint, text, jsonb, bigint) to service_role;
grant execute on function public.apply_opportunity_stage_change(bigint, jsonb, bigint[], jsonb, boolean, bigint, jsonb, jsonb, jsonb, jsonb) to service_role;

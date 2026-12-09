-- Processes and their tasks (spec/08), and the functions that store a finished plan.
--
-- Same approach as the other write functions: the application decides what is allowed and which
-- timeline entries belong to the change (pure functions in src/lib/domain/processes.ts), and these
-- functions store the plan in one transaction, so a change and its entries are never stored apart.
-- They run as the caller (security invoker) and are executable by service_role only. A guard that
-- fails raises an exception whose message is a code the application maps to a message: the state
-- can have changed between reading and writing.

create table public.processes (
  id bigint generated always as identity primary key,
  opportunity_id bigint not null references public.opportunities (id),
  type text not null default 'project_start' check (type in ('project_start')),
  new_customer boolean not null,
  status text not null default 'running' check (status in ('running', 'completed', 'cancelled')),
  stage text not null default 'kickoff' check (stage in ('kickoff', 'scheduling', 'start')),
  owner_id bigint not null references public.app_users (id),
  template_version smallint not null,
  -- Set once a mandatory task is more than 3 days overdue. A visible flag, there are no notifications.
  escalated boolean not null default false,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  cancel_reason text check (char_length(cancel_reason) between 1 and 5000),
  constraint processes_ended_check check ((status = 'running') = (ended_at is null)),
  constraint processes_cancelled_reason_check check ((status = 'cancelled') = (cancel_reason is not null))
);

-- One running process per opportunity and type.
create unique index processes_one_running_idx on public.processes (opportunity_id, type) where status = 'running';
create index processes_opportunity_id_idx on public.processes (opportunity_id);
create index processes_owner_id_idx on public.processes (owner_id);

create table public.process_tasks (
  id bigint generated always as identity primary key,
  process_id bigint not null references public.processes (id),
  stage text not null check (stage in ('kickoff', 'scheduling', 'start')),
  -- The key of the template task, null for a task a user added.
  template_key text,
  title text not null check (title = btrim(title) and char_length(title) between 1 and 200),
  description text check (char_length(description) <= 5000),
  mandatory boolean not null default false,
  assignee_id bigint not null references public.app_users (id),
  due_date date not null,
  status text not null default 'open' check (status in ('open', 'done', 'skipped')),
  closing_note text check (char_length(closing_note) <= 5000),
  closed_at timestamptz,
  closed_by bigint references public.app_users (id),
  -- When this task escalated the process. Set once, so the entry is written once per task.
  escalated_at timestamptz,
  created_at timestamptz not null default now(),
  constraint process_tasks_closed_check check ((status = 'open') = (closed_at is null))
);

create index process_tasks_process_id_idx on public.process_tasks (process_id);
-- My tasks and the overdue check look at open tasks only.
create index process_tasks_open_assignee_idx on public.process_tasks (assignee_id, due_date) where status = 'open';
create index process_tasks_closed_by_idx on public.process_tasks (closed_by) where closed_by is not null;

-- A timeline entry may belong to a process too, for the timeline and history of the process page.
alter table public.timeline_entries add column process_id bigint references public.processes (id);
create index timeline_entries_process_idx on public.timeline_entries (process_id, created_at desc) where process_id is not null;

alter table public.timeline_entries drop constraint timeline_entries_entry_type_check;
alter table public.timeline_entries add constraint timeline_entries_entry_type_check check (entry_type in (
  'note', 'next_action_completed', 'next_action_removed', 'created',
  'stage_changed', 'owner_changed', 'deal_value_changed', 'next_action_changed',
  'reopened', 'relationship_promoted', 'company_changed', 'archived', 'restored',
  'delivery_dates_set', 'staffing_changed', 'process_started', 'process_stage_completed',
  'process_completed', 'process_cancelled', 'process_escalated', 'task_added', 'task_done',
  'task_skipped', 'task_reassigned', 'task_due_date_changed', 'process_owner_changed'
));

alter table public.processes enable row level security;
alter table public.process_tasks enable row level security;

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

-- Writes entries ({ entry_type, detail }) on the opportunity timeline of a process.
create function public.add_process_entries(p_process_id bigint, p_entries jsonb, p_actor bigint)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_opportunity bigint;
  v_entry jsonb;
begin
  select opportunity_id into v_opportunity from public.processes where id = p_process_id;
  for v_entry in select * from jsonb_array_elements(coalesce(p_entries, '[]'::jsonb)) loop
    insert into public.timeline_entries (opportunity_id, process_id, entry_type, detail, actor_id)
    values (v_opportunity, p_process_id, v_entry ->> 'entry_type', v_entry ->> 'detail', p_actor);
  end loop;
end;
$$;

-- Locks a running process, or raises process_not_running.
create function public.lock_running_process(p_process_id bigint)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform 1 from public.processes where id = p_process_id and status = 'running' for update;
  if not found then
    raise exception 'process_not_running';
  end if;
end;
$$;

-- Marks an open task done or skipped, with its note or reason.
create function public.close_process_task(
  p_task_id bigint,
  p_status text,
  p_note text,
  p_actor bigint,
  p_entries jsonb default '[]'::jsonb
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_process bigint;
begin
  if p_status not in ('done', 'skipped') then
    raise exception 'invalid_status';
  end if;
  select process_id into v_process from public.process_tasks where id = p_task_id;
  if not found then
    raise exception 'task_not_found' using errcode = 'no_data_found';
  end if;
  perform public.lock_running_process(v_process);
  update public.process_tasks
  set status = p_status, closing_note = p_note, closed_at = now(), closed_by = p_actor
  where id = p_task_id and status = 'open';
  if not found then
    raise exception 'task_not_open';
  end if;
  perform public.add_process_entries(v_process, p_entries, p_actor);
end;
$$;

-- Adds a task by a user. Returns its id.
create function public.add_process_task(
  p_process_id bigint,
  p_stage text,
  p_title text,
  p_description text,
  p_assignee bigint,
  p_due_date date,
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
  perform public.lock_running_process(p_process_id);
  insert into public.process_tasks (process_id, stage, title, description, mandatory, assignee_id, due_date)
  values (p_process_id, p_stage, p_title, p_description, false, p_assignee, p_due_date)
  returning id into v_id;
  perform public.add_process_entries(p_process_id, p_entries, p_actor);
  return v_id;
end;
$$;

-- Changes the assignee and/or the due date of an open task. Only the keys present are changed.
create function public.update_process_task(
  p_task_id bigint,
  p_fields jsonb,
  p_actor bigint,
  p_entries jsonb default '[]'::jsonb
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_process bigint;
begin
  select process_id into v_process from public.process_tasks where id = p_task_id;
  if not found then
    raise exception 'task_not_found' using errcode = 'no_data_found';
  end if;
  perform public.lock_running_process(v_process);
  update public.process_tasks set
    assignee_id = case when p_fields ? 'assignee_id' then (p_fields ->> 'assignee_id')::bigint else assignee_id end,
    due_date = case when p_fields ? 'due_date' then (p_fields ->> 'due_date')::date else due_date end
  where id = p_task_id and status = 'open';
  if not found then
    raise exception 'task_not_open';
  end if;
  perform public.add_process_entries(v_process, p_entries, p_actor);
end;
$$;

-- Completes the current stage. p_next is the stage that follows, or null to complete the process.
create function public.complete_process_stage(
  p_process_id bigint,
  p_from text,
  p_next text,
  p_actor bigint,
  p_entries jsonb default '[]'::jsonb
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform public.lock_running_process(p_process_id);
  perform 1 from public.processes where id = p_process_id and stage = p_from;
  if not found then
    raise exception 'stage_changed';
  end if;
  perform 1 from public.process_tasks
  where process_id = p_process_id and stage = p_from and mandatory and status = 'open';
  if found then
    raise exception 'mandatory_open';
  end if;
  if p_next is null then
    update public.processes set status = 'completed', ended_at = now() where id = p_process_id;
  else
    update public.processes set stage = p_next where id = p_process_id;
  end if;
  perform public.add_process_entries(p_process_id, p_entries, p_actor);
end;
$$;

create function public.cancel_process(p_process_id bigint, p_reason text, p_actor bigint, p_entries jsonb default '[]'::jsonb)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform public.lock_running_process(p_process_id);
  update public.processes set status = 'cancelled', ended_at = now(), cancel_reason = p_reason where id = p_process_id;
  perform public.add_process_entries(p_process_id, p_entries, p_actor);
end;
$$;

create function public.set_process_owner(p_process_id bigint, p_owner bigint, p_actor bigint, p_entries jsonb default '[]'::jsonb)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform public.lock_running_process(p_process_id);
  update public.processes set owner_id = p_owner where id = p_process_id;
  perform public.add_process_entries(p_process_id, p_entries, p_actor);
end;
$$;

-- Marks tasks as escalated and flags their processes. p_items is [{ task_id, detail }].
-- A task that has escalated before, or is no longer open, is skipped, so an entry is written once
-- per task. Returns how many tasks escalated.
create function public.escalate_tasks(p_items jsonb)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_item jsonb;
  v_process bigint;
  v_count integer := 0;
begin
  for v_item in select * from jsonb_array_elements(p_items) loop
    update public.process_tasks t
    set escalated_at = now()
    from public.processes p
    where t.id = (v_item ->> 'task_id')::bigint
      and t.escalated_at is null
      and t.status = 'open'
      and p.id = t.process_id
      and p.status = 'running'
    returning t.process_id into v_process;
    if found then
      update public.processes set escalated = true where id = v_process;
      perform public.add_process_entries(
        v_process,
        jsonb_build_array(jsonb_build_object('entry_type', 'process_escalated', 'detail', v_item ->> 'detail')),
        null
      );
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;

-- A stage change of an opportunity, with what it does to its processes, in one transaction.
--   p_start:  { owner_id, new_customer, template_version, tasks: [...], entry: { entry_type, detail } }
--             starts a project start process (the opportunity is won).
--   p_cancel: { reason, detail } cancels the running process, if any (the opportunity left Won).
-- The rest is as apply_opportunity_update.
create function public.apply_opportunity_stage_change(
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
  end if;
end;
$$;

revoke execute on function public.add_process_entries(bigint, jsonb, bigint) from public, anon, authenticated;
revoke execute on function public.lock_running_process(bigint) from public, anon, authenticated;
revoke execute on function public.close_process_task(bigint, text, text, bigint, jsonb) from public, anon, authenticated;
revoke execute on function public.add_process_task(bigint, text, text, text, bigint, date, bigint, jsonb) from public, anon, authenticated;
revoke execute on function public.update_process_task(bigint, jsonb, bigint, jsonb) from public, anon, authenticated;
revoke execute on function public.complete_process_stage(bigint, text, text, bigint, jsonb) from public, anon, authenticated;
revoke execute on function public.cancel_process(bigint, text, bigint, jsonb) from public, anon, authenticated;
revoke execute on function public.set_process_owner(bigint, bigint, bigint, jsonb) from public, anon, authenticated;
revoke execute on function public.escalate_tasks(jsonb) from public, anon, authenticated;
revoke execute on function public.apply_opportunity_stage_change(bigint, jsonb, bigint[], jsonb, boolean, bigint, jsonb, jsonb) from public, anon, authenticated;

grant execute on function public.add_process_entries(bigint, jsonb, bigint) to service_role;
grant execute on function public.lock_running_process(bigint) to service_role;
grant execute on function public.close_process_task(bigint, text, text, bigint, jsonb) to service_role;
grant execute on function public.add_process_task(bigint, text, text, text, bigint, date, bigint, jsonb) to service_role;
grant execute on function public.update_process_task(bigint, jsonb, bigint, jsonb) to service_role;
grant execute on function public.complete_process_stage(bigint, text, text, bigint, jsonb) to service_role;
grant execute on function public.cancel_process(bigint, text, bigint, jsonb) to service_role;
grant execute on function public.set_process_owner(bigint, bigint, bigint, jsonb) to service_role;
grant execute on function public.escalate_tasks(jsonb) to service_role;
grant execute on function public.apply_opportunity_stage_change(bigint, jsonb, bigint[], jsonb, boolean, bigint, jsonb, jsonb) to service_role;

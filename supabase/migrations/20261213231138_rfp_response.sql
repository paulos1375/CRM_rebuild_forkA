-- RFP response (spec/processes/process-rfp-response.md): the fourth process type, the RFP flag on the opportunity,
-- the key dates on the process, and the functions that start it and change its dates.
--
-- Same approach as the other write functions: the application plans (src/lib/domain/processes.ts) and these
-- functions store the plan in one transaction. They run as the caller (security invoker), are executable by
-- service_role only, and raise a code as the exception message when a guard fails, because the state can have
-- changed between reading and writing.

-- 1. The flag on the opportunity ---------------------------------------------------------------------

alter table public.opportunities add column rfp boolean not null default false;

-- Rule 4: the flag is locked while an RFP response runs.
create function public.guard_rfp_flag()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.rfp and not new.rfp
     and exists (select 1 from public.processes where opportunity_id = new.id and type = 'rfp_response' and status = 'running') then
    raise exception 'rfp_locked';
  end if;
  return new;
end;
$$;

create trigger opportunities_rfp_flag before update of rfp on public.opportunities
  for each row execute function public.guard_rfp_flag();

-- 2. The type, its stages and its key dates ------------------------------------------------------------

alter table public.processes drop constraint processes_type_check;
alter table public.processes add constraint processes_type_check
  check (type in ('project_start', 'proposal_review', 'lost_deal_followup', 'rfp_response'));

alter table public.processes drop constraint processes_stage_check;
alter table public.processes add constraint processes_stage_check check (
  (type = 'project_start' and stage in ('kickoff', 'scheduling', 'start'))
  or (type = 'proposal_review' and stage in ('prepare', 'review', 'send'))
  or (type = 'lost_deal_followup' and stage in ('debrief', 'stay_in_touch'))
  or (type = 'rfp_response' and stage in ('qualify', 'questions', 'reply', 'present'))
);

alter table public.processes
  add column question_round boolean,
  add column question_deadline date,
  add column submission_deadline date,
  add column presentation_date date;

-- The key dates belong to this type and are always complete and in order (rules 3 and 10).
alter table public.processes add constraint processes_key_dates_check check (
  case
    when type = 'rfp_response' then
      question_round is not null
      and submission_deadline is not null
      and (question_round = (question_deadline is not null))
      and (question_deadline is null or question_deadline <= submission_deadline)
      and (presentation_date is null or presentation_date >= submission_deadline)
    else question_round is null and question_deadline is null and submission_deadline is null and presentation_date is null
  end
);

alter table public.process_tasks drop constraint process_tasks_stage_check;
alter table public.process_tasks add constraint process_tasks_stage_check check (stage in (
  'kickoff', 'scheduling', 'start', 'prepare', 'review', 'send', 'debrief', 'stay_in_touch',
  'qualify', 'questions', 'reply', 'present'
));

-- A due date that a user changed by hand does not move with the key dates (rule 10), and a task of a template can
-- name the number of days after which it escalates the process (rule 11). Null means the usual 3 days.
alter table public.process_tasks
  add column moved_by_hand boolean not null default false,
  add column escalate_after_days smallint check (escalate_after_days between 1 and 30);

-- 3. Timeline ----------------------------------------------------------------------------------------------

alter table public.timeline_entries drop constraint timeline_entries_entry_type_check;
alter table public.timeline_entries add constraint timeline_entries_entry_type_check check (entry_type in (
  'note', 'next_action_completed', 'next_action_removed', 'created',
  'stage_changed', 'owner_changed', 'deal_value_changed', 'next_action_changed',
  'reopened', 'relationship_promoted', 'company_changed', 'archived', 'restored',
  'delivery_dates_set', 'staffing_changed', 'process_started', 'process_stage_completed',
  'process_completed', 'process_cancelled', 'process_escalated', 'task_added', 'task_done',
  'task_skipped', 'task_reassigned', 'task_due_date_changed', 'process_owner_changed',
  'project_created', 'project_completed', 'project_suspended', 'project_resumed',
  'project_cancelled', 'project_dates_changed', 'project_lead_changed', 'akta_profile',
  'rfp_changed', 'rfp_dates_changed'
));

-- 4. Functions -------------------------------------------------------------------------------------------

-- Stores a started process: the row, its tasks and the "started" entry. Returns its id. Now also reads the key
-- dates of an RFP response and the escalation days of a task. Same signature as before.
--   p_start: { owner_id, new_customer, template_version, tasks: [...], entry, question_round, question_deadline,
--              submission_deadline, presentation_date }
create or replace function public.create_process(p_opportunity_id bigint, p_type text, p_start jsonb, p_actor bigint)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_process bigint;
begin
  insert into public.processes (
    opportunity_id, type, stage, new_customer, owner_id, template_version,
    question_round, question_deadline, submission_deadline, presentation_date
  )
  values (
    p_opportunity_id,
    p_type,
    case p_type
      when 'project_start' then 'kickoff'
      when 'proposal_review' then 'prepare'
      when 'lost_deal_followup' then 'debrief'
      when 'rfp_response' then 'qualify'
    end,
    (p_start ->> 'new_customer')::boolean,
    (p_start ->> 'owner_id')::bigint,
    (p_start ->> 'template_version')::smallint,
    (p_start ->> 'question_round')::boolean,
    (p_start ->> 'question_deadline')::date,
    (p_start ->> 'submission_deadline')::date,
    (p_start ->> 'presentation_date')::date
  )
  returning id into v_process;

  insert into public.process_tasks (process_id, stage, template_key, title, mandatory, assignee_id, due_date, independent_review, escalate_after_days)
  select v_process, t.stage, t.template_key, t.title, t.mandatory, t.assignee_id, t.due_date, coalesce(t.independent_review, false), t.escalate_after_days
  from jsonb_to_recordset(p_start -> 'tasks') as t(
    template_key text, stage text, title text, mandatory boolean, assignee_id bigint, due_date date, independent_review boolean, escalate_after_days smallint
  );

  perform public.add_process_entries(v_process, jsonb_build_array(p_start -> 'entry'), p_actor);
  return v_process;
end;
$$;

-- Starts an RFP response on an open opportunity and sets its RFP flag, in one transaction (rules 1, 2 and 5).
-- Guards: opportunity_not_open, process_running.
create function public.start_rfp_response(p_opportunity_id bigint, p_start jsonb, p_actor bigint)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_opportunity public.opportunities%rowtype;
begin
  select * into v_opportunity from public.opportunities where id = p_opportunity_id for update;
  if not found or v_opportunity.archived or v_opportunity.stage not in ('new', 'qualified', 'proposal', 'negotiation') then
    raise exception 'opportunity_not_open';
  end if;
  if exists (select 1 from public.processes where opportunity_id = p_opportunity_id and type = 'rfp_response' and status = 'running') then
    raise exception 'process_running';
  end if;
  if not v_opportunity.rfp then
    update public.opportunities set rfp = true where id = p_opportunity_id;
    insert into public.timeline_entries (opportunity_id, entry_type, detail, actor_id)
    values (p_opportunity_id, 'rfp_changed', 'Marked as a formal RFP', p_actor);
  end if;
  perform public.create_process(p_opportunity_id, 'rfp_response', p_start, p_actor);
end;
$$;

-- Creates an opportunity that is an RFP and starts its RFP response in the same transaction (rule 1): when a rule
-- of the start is not met, nothing is created. Same arguments as create_opportunity, and the start.
create function public.create_rfp_opportunity(
  p_name text,
  p_company_id bigint,
  p_new_company_name text,
  p_owner bigint,
  p_priority text,
  p_actor bigint,
  p_start jsonb
)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_id bigint;
begin
  v_id := public.create_opportunity(p_name, p_company_id, p_new_company_name, p_owner, p_priority, p_actor);
  perform public.start_rfp_response(v_id, p_start, p_actor);
  return v_id;
end;
$$;

-- Removes the RFP flag of an opportunity (rule 4). Guard: rfp_locked, raised by the trigger while the process runs.
create function public.clear_rfp_flag(p_opportunity_id bigint, p_actor bigint)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.opportunities set rfp = false where id = p_opportunity_id and rfp;
  if found then
    insert into public.timeline_entries (opportunity_id, entry_type, detail, actor_id)
    values (p_opportunity_id, 'rfp_changed', 'RFP flag removed', p_actor);
  end if;
end;
$$;

-- Changes the key dates of a running RFP response (rule 10): the dates, the open tasks that move with them, the
-- tasks that appear because a presentation date is set (rule 9), and the entries. Guard: process_not_running.
--   p_dates      { question_deadline, submission_deadline, presentation_date }, each a date or null
--   p_task_moves [{ task_id, due_date }]
--   p_new_tasks  [{ template_key, stage, title, mandatory, assignee_id, due_date, escalate_after_days }]
create function public.update_rfp_dates(
  p_process_id bigint,
  p_dates jsonb,
  p_task_moves jsonb,
  p_new_tasks jsonb,
  p_actor bigint,
  p_entries jsonb
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_move jsonb;
begin
  perform public.lock_running_process(p_process_id);
  update public.processes set
    question_deadline = (p_dates ->> 'question_deadline')::date,
    submission_deadline = (p_dates ->> 'submission_deadline')::date,
    presentation_date = (p_dates ->> 'presentation_date')::date
  where id = p_process_id and type = 'rfp_response';
  if not found then
    raise exception 'process_not_running';
  end if;
  for v_move in select * from jsonb_array_elements(coalesce(p_task_moves, '[]'::jsonb)) loop
    update public.process_tasks
    set due_date = (v_move ->> 'due_date')::date
    where id = (v_move ->> 'task_id')::bigint and process_id = p_process_id and status = 'open';
  end loop;
  insert into public.process_tasks (process_id, stage, template_key, title, mandatory, assignee_id, due_date, escalate_after_days)
  select p_process_id, t.stage, t.template_key, t.title, t.mandatory, t.assignee_id, t.due_date, t.escalate_after_days
  from jsonb_to_recordset(coalesce(p_new_tasks, '[]'::jsonb)) as t(
    template_key text, stage text, title text, mandatory boolean, assignee_id bigint, due_date date, escalate_after_days smallint
  );
  perform public.add_process_entries(p_process_id, p_entries, p_actor);
end;
$$;

-- A due date changed by a user is marked, so a change of the key dates does not move it (rule 10).
create or replace function public.update_process_task(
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
    due_date = case when p_fields ? 'due_date' then (p_fields ->> 'due_date')::date else due_date end,
    moved_by_hand = moved_by_hand or (p_fields ? 'due_date')
  where id = p_task_id and status = 'open';
  if not found then
    raise exception 'task_not_open';
  end if;
  perform public.add_process_entries(v_process, p_entries, p_actor);
end;
$$;

-- 5. Access ----------------------------------------------------------------------------------------------

revoke execute on function public.guard_rfp_flag() from public, anon, authenticated;
revoke execute on function public.start_rfp_response(bigint, jsonb, bigint) from public, anon, authenticated;
revoke execute on function public.create_rfp_opportunity(text, bigint, text, bigint, text, bigint, jsonb) from public, anon, authenticated;
revoke execute on function public.clear_rfp_flag(bigint, bigint) from public, anon, authenticated;
revoke execute on function public.update_rfp_dates(bigint, jsonb, jsonb, jsonb, bigint, jsonb) from public, anon, authenticated;

grant execute on function public.start_rfp_response(bigint, jsonb, bigint) to service_role;
grant execute on function public.create_rfp_opportunity(text, bigint, text, bigint, text, bigint, jsonb) to service_role;
grant execute on function public.clear_rfp_flag(bigint, bigint) to service_role;
grant execute on function public.update_rfp_dates(bigint, jsonb, jsonb, jsonb, bigint, jsonb) to service_role;

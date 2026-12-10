-- The staffing checks of two process tasks (spec/11 rules 7 and 8) inside the transaction that closes
-- them. The application checks first to give a clear message; this check under the project lock makes
-- sure a role cannot be removed or emptied between that check and the closing of the task.
--
-- close_process_task gets a sixth argument, p_check: null (no check, the default), 'define_roles' (the
-- project has at least one role need) or 'pick_employees' (it has some and every one has an employee).
-- The old five-argument function is replaced, so existing callers keep working through the default.

drop function public.close_process_task(bigint, text, text, bigint, jsonb);

create function public.close_process_task(
  p_task_id bigint,
  p_status text,
  p_note text,
  p_actor bigint,
  p_entries jsonb default '[]'::jsonb,
  p_check text default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_process bigint;
  v_project bigint;
begin
  if p_status not in ('done', 'skipped') then
    raise exception 'invalid_status';
  end if;
  select process_id into v_process from public.process_tasks where id = p_task_id;
  if not found then
    raise exception 'task_not_found' using errcode = 'no_data_found';
  end if;
  perform public.lock_running_process(v_process);

  if p_check is not null then
    -- Same lock the role need functions take, so they wait for this transaction and the other way round.
    select pr.id into v_project
    from public.projects pr
    join public.processes p on p.opportunity_id = pr.opportunity_id
    where p.id = v_process
    for update of pr;
    if v_project is null or not exists (select 1 from public.role_needs where project_id = v_project) then
      raise exception 'needs_role_need';
    end if;
    if p_check = 'pick_employees' and exists (select 1 from public.role_needs where project_id = v_project and employee_id is null) then
      raise exception 'needs_employees';
    end if;
  end if;

  update public.process_tasks
  set status = p_status, closing_note = p_note, closed_at = now(), closed_by = p_actor
  where id = p_task_id and status = 'open';
  if not found then
    raise exception 'task_not_open';
  end if;
  perform public.add_process_entries(v_process, p_entries, p_actor);
end;
$$;

revoke execute on function public.close_process_task(bigint, text, text, bigint, jsonb, text) from public, anon, authenticated;
grant execute on function public.close_process_task(bigint, text, text, bigint, jsonb, text) to service_role;

-- The delivery dates widget (spec/12, "Confirm the agreed delivery dates"): the dates of the project are
-- confirmed, and changed when they differ, in the same transaction that completes the task.
--
-- complete_guided_task gets a ninth argument, p_dates: null (the dates stay as they are, the default) or
-- { "start": date, "end": date } to set the delivery period of the project. The application checks the
-- dates and plans the entries; this function stores them and raises needs_project when the opportunity
-- has no active project. The old eight-argument function is replaced, so existing callers keep working
-- through the default.

drop function public.complete_guided_task(bigint, text, jsonb, jsonb, bigint, bigint, jsonb, jsonb);

create function public.complete_guided_task(
  p_task_id bigint,
  p_note text,
  p_answers jsonb,
  p_company jsonb,
  p_lead bigint,
  p_actor bigint,
  p_entries jsonb default '[]'::jsonb,
  p_project_entries jsonb default '[]'::jsonb,
  p_dates jsonb default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_process bigint;
  v_opportunity bigint;
  v_project bigint;
begin
  select process_id into v_process from public.process_tasks where id = p_task_id;
  if not found then
    raise exception 'task_not_found' using errcode = 'no_data_found';
  end if;
  perform public.lock_running_process(v_process);
  select opportunity_id into v_opportunity from public.processes where id = v_process;

  if p_company is not null and p_company <> '{}'::jsonb then
    update public.companies c
    set invoice_email = case when p_company ? 'invoice_email' then p_company ->> 'invoice_email' else c.invoice_email end,
        customer_reference = case when p_company ? 'customer_reference' then p_company ->> 'customer_reference' else c.customer_reference end,
        payment_term_days = case when p_company ? 'payment_term_days' then (p_company ->> 'payment_term_days')::smallint else c.payment_term_days end
    from public.opportunities o
    where o.id = v_opportunity and c.id = o.company_id;
  end if;

  if p_lead is not null or p_dates is not null then
    -- The project of a running process is active, so a missing active project is a stale page.
    select id into v_project from public.projects where opportunity_id = v_opportunity and status = 'active' for update;
    if not found then
      raise exception 'needs_project';
    end if;
    if p_lead is not null then
      update public.projects set lead_id = p_lead where id = v_project;
    end if;
    if p_dates is not null then
      update public.projects set start_date = (p_dates ->> 'start')::date, end_date = (p_dates ->> 'end')::date where id = v_project;
    end if;
    perform public.add_project_entries(v_project, p_project_entries, p_actor);
  end if;

  update public.process_tasks
  set status = 'done', closing_note = p_note, answers = p_answers, closed_at = now(), closed_by = p_actor
  where id = p_task_id and status = 'open';
  if not found then
    raise exception 'task_not_open';
  end if;
  perform public.add_process_entries(v_process, p_entries, p_actor);
end;
$$;

revoke execute on function public.complete_guided_task(bigint, text, jsonb, jsonb, bigint, bigint, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.complete_guided_task(bigint, text, jsonb, jsonb, bigint, bigint, jsonb, jsonb, jsonb) to service_role;

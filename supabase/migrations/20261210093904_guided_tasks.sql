-- Guided tasks (spec/12): the invoicing details on the company, the answers of a form on the task, and
-- one function that stores the answers and completes the task in the same transaction (rule 2), so a
-- task is never done without its data.
--
-- Same approach as the other write functions: the application checks the answers and decides which
-- timeline entries belong to the change (src/lib/domain/processes.ts and task-forms.ts), and this
-- function stores the plan. It runs as the caller (security invoker), is executable by service_role
-- only, and raises a code as the exception message when a guard fails.

-- Rule 5: data with a life beyond the process lives on the record. The invoicing task fills these in.
alter table public.companies
  add column invoice_email text check (char_length(invoice_email) <= 200 and invoice_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  add column customer_reference text check (char_length(customer_reference) between 1 and 200),
  add column payment_term_days smallint check (payment_term_days between 0 and 365);

-- Data that only proves a step happened stays on the task, as a JSON object of its form.
alter table public.process_tasks
  add column answers jsonb check (jsonb_typeof(answers) = 'object');

-- Changing the lead of a project by a handover is a timeline entry of its own.
alter table public.timeline_entries drop constraint timeline_entries_entry_type_check;
alter table public.timeline_entries add constraint timeline_entries_entry_type_check check (entry_type in (
  'note', 'next_action_completed', 'next_action_removed', 'created',
  'stage_changed', 'owner_changed', 'deal_value_changed', 'next_action_changed',
  'reopened', 'relationship_promoted', 'company_changed', 'archived', 'restored',
  'delivery_dates_set', 'staffing_changed', 'process_started', 'process_stage_completed',
  'process_completed', 'process_cancelled', 'process_escalated', 'task_added', 'task_done',
  'task_skipped', 'task_reassigned', 'task_due_date_changed', 'process_owner_changed',
  'project_created', 'project_completed', 'project_suspended', 'project_resumed',
  'project_cancelled', 'project_dates_changed', 'project_lead_changed'
));

-- Completes a task together with what its form collected.
--   p_note            the note of the task (the pasted text of a win message), or null
--   p_answers         the answers saved on the task, or null
--   p_company         the fields to set on the company of the opportunity: any of invoice_email,
--                     customer_reference, payment_term_days. Only the keys present are changed.
--   p_lead            the user who becomes the lead of the project, or null
--   p_entries         timeline entries of the process; p_project_entries those of the project
create function public.complete_guided_task(
  p_task_id bigint,
  p_note text,
  p_answers jsonb,
  p_company jsonb,
  p_lead bigint,
  p_actor bigint,
  p_entries jsonb default '[]'::jsonb,
  p_project_entries jsonb default '[]'::jsonb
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

  if p_lead is not null then
    update public.projects set lead_id = p_lead where opportunity_id = v_opportunity and status = 'active' returning id into v_project;
    if not found then
      raise exception 'needs_project';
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

revoke execute on function public.complete_guided_task(bigint, text, jsonb, jsonb, bigint, bigint, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.complete_guided_task(bigint, text, jsonb, jsonb, bigint, bigint, jsonb, jsonb) to service_role;

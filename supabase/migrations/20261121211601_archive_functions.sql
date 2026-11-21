-- Archiving and restoring a company, contact or opportunity (spec/04, Archiving).
--
-- The application builds the timeline entry. This function stores the flag and the
-- entry in one transaction, and re-checks the two rules that depend on other rows,
-- while holding a lock on the record, so a concurrent change cannot slip past them:
--   * a company with open, non-archived opportunities cannot be archived;
--   * an open opportunity cannot be restored under an archived company.
-- Setting the state a record already has does nothing and logs nothing.
-- Runs as the caller (security invoker), executable by service_role only.

create function public.set_record_archived(
  p_record text,
  p_id bigint,
  p_archived boolean,
  p_timeline jsonb default '[]'::jsonb,
  p_actor bigint default null
)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_current boolean;
  v_entry jsonb;
begin
  if p_record = 'company' then
    select archived into v_current from public.companies where id = p_id for update;
    if not found then
      raise exception 'Company % does not exist', p_id using errcode = 'no_data_found';
    end if;
    if v_current = p_archived then return false; end if;
    if p_archived and exists (
      select 1 from public.opportunities
      where company_id = p_id and not archived and stage not in ('won', 'lost')
    ) then
      raise exception 'company_has_open_opportunities' using errcode = 'check_violation';
    end if;
    update public.companies set archived = p_archived where id = p_id;

  elsif p_record = 'contact' then
    select archived into v_current from public.contacts where id = p_id for update;
    if not found then
      raise exception 'Contact % does not exist', p_id using errcode = 'no_data_found';
    end if;
    if v_current = p_archived then return false; end if;
    update public.contacts set archived = p_archived where id = p_id;

  elsif p_record = 'opportunity' then
    select o.archived into v_current from public.opportunities o where o.id = p_id for update;
    if not found then
      raise exception 'Opportunity % does not exist', p_id using errcode = 'no_data_found';
    end if;
    if v_current = p_archived then return false; end if;
    if not p_archived and exists (
      select 1
      from public.opportunities o
      join public.companies c on c.id = o.company_id
      where o.id = p_id and c.archived and o.stage not in ('won', 'lost')
    ) then
      raise exception 'company_archived' using errcode = 'check_violation';
    end if;
    update public.opportunities set archived = p_archived where id = p_id;

  else
    raise exception 'Unknown record type %', p_record using errcode = 'invalid_parameter_value';
  end if;

  for v_entry in select * from jsonb_array_elements(p_timeline) loop
    insert into public.timeline_entries (company_id, contact_id, opportunity_id, entry_type, detail, actor_id)
    values (
      case when p_record = 'company' then p_id end,
      case when p_record = 'contact' then p_id end,
      case when p_record = 'opportunity' then p_id end,
      v_entry ->> 'entry_type',
      v_entry ->> 'detail',
      p_actor
    );
  end loop;

  return true;
end;
$$;

revoke execute on function public.set_record_archived(text, bigint, boolean, jsonb, bigint) from public, anon, authenticated;
grant execute on function public.set_record_archived(text, bigint, boolean, jsonb, bigint) to service_role;

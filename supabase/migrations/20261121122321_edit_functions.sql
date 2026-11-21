-- Editing companies and contacts, and moving an opportunity to another company.
--
-- Same approach as the earlier write functions: the application decides what is
-- allowed and which timeline entries belong to the change, and these functions
-- store the finished plan in one transaction, so a change and its entries can
-- never be stored apart. All run as the caller (security invoker) and are
-- executable by service_role only.

-- apply_opportunity_update now also accepts a company_id key in p_fields.
create or replace function public.apply_opportunity_update(
  p_opportunity_id bigint,
  p_fields jsonb default '{}'::jsonb,
  p_propositions bigint[] default null,
  p_set_next_action boolean default false,
  p_next_action jsonb default null,
  p_timeline jsonb default '[]'::jsonb,
  p_promote_company boolean default false,
  p_actor bigint default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_company bigint;
  v_entry jsonb;
begin
  select company_id into v_company
  from public.opportunities
  where id = p_opportunity_id
  for update;

  if not found then
    raise exception 'Opportunity % does not exist', p_opportunity_id using errcode = 'no_data_found';
  end if;

  update public.opportunities set
    company_id = case when p_fields ? 'company_id' then (p_fields ->> 'company_id')::bigint else company_id end,
    name = case when p_fields ? 'name' then p_fields ->> 'name' else name end,
    owner_id = case when p_fields ? 'owner_id' then (p_fields ->> 'owner_id')::bigint else owner_id end,
    stage = case when p_fields ? 'stage' then p_fields ->> 'stage' else stage end,
    priority = case when p_fields ? 'priority' then p_fields ->> 'priority' else priority end,
    deal_value = case when p_fields ? 'deal_value' then (p_fields ->> 'deal_value')::numeric else deal_value end,
    expected_close_date = case when p_fields ? 'expected_close_date' then (p_fields ->> 'expected_close_date')::date else expected_close_date end,
    project_start_date = case when p_fields ? 'project_start_date' then (p_fields ->> 'project_start_date')::date else project_start_date end,
    project_end_date = case when p_fields ? 'project_end_date' then (p_fields ->> 'project_end_date')::date else project_end_date end,
    win_percentage = case when p_fields ? 'win_percentage' then (p_fields ->> 'win_percentage')::smallint else win_percentage end,
    closing_reason = case when p_fields ? 'closing_reason' then p_fields ->> 'closing_reason' else closing_reason end,
    closing_note = case when p_fields ? 'closing_note' then p_fields ->> 'closing_note' else closing_note end,
    closed_date = case when p_fields ? 'closed_date' then (p_fields ->> 'closed_date')::date else closed_date end
  where id = p_opportunity_id;

  if p_propositions is not null then
    delete from public.opportunity_propositions where opportunity_id = p_opportunity_id;
    insert into public.opportunity_propositions (opportunity_id, proposition_id)
    select p_opportunity_id, proposition_id from unnest(p_propositions) as proposition_id;
  end if;

  if p_set_next_action then
    if p_next_action is null or jsonb_typeof(p_next_action) = 'null' then
      delete from public.next_actions where opportunity_id = p_opportunity_id;
    else
      insert into public.next_actions (opportunity_id, type, due_date, note)
      values (
        p_opportunity_id,
        p_next_action ->> 'type',
        (p_next_action ->> 'due_date')::date,
        p_next_action ->> 'note'
      )
      on conflict (opportunity_id) do update
        set type = excluded.type, due_date = excluded.due_date, note = excluded.note;
    end if;
  end if;

  if p_promote_company then
    update public.companies
    set relationship = 'customer'
    where id = v_company and relationship = 'prospect';
  end if;

  for v_entry in select * from jsonb_array_elements(p_timeline) loop
    insert into public.timeline_entries (company_id, opportunity_id, entry_type, detail, actor_id)
    values (
      case when v_entry ->> 'record' = 'company' then v_company end,
      case when v_entry ->> 'record' = 'opportunity' then p_opportunity_id end,
      v_entry ->> 'entry_type',
      v_entry ->> 'detail',
      p_actor
    );
  end loop;
end;
$$;

-- Updates one company. Only the keys present in p_fields are changed, a JSON null clears the column.
-- p_timeline holds { entry_type, detail } entries for this company.
create function public.apply_company_update(
  p_company_id bigint,
  p_fields jsonb default '{}'::jsonb,
  p_timeline jsonb default '[]'::jsonb,
  p_actor bigint default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_entry jsonb;
begin
  perform 1 from public.companies where id = p_company_id for update;
  if not found then
    raise exception 'Company % does not exist', p_company_id using errcode = 'no_data_found';
  end if;

  update public.companies set
    name = case when p_fields ? 'name' then p_fields ->> 'name' else name end,
    website = case when p_fields ? 'website' then p_fields ->> 'website' else website end,
    industry = case when p_fields ? 'industry' then p_fields ->> 'industry' else industry end,
    size = case when p_fields ? 'size' then p_fields ->> 'size' else size end,
    country = case when p_fields ? 'country' then p_fields ->> 'country' else country end,
    city = case when p_fields ? 'city' then p_fields ->> 'city' else city end,
    relationship = case when p_fields ? 'relationship' then p_fields ->> 'relationship' else relationship end,
    owner_id = case when p_fields ? 'owner_id' then (p_fields ->> 'owner_id')::bigint else owner_id end
  where id = p_company_id;

  for v_entry in select * from jsonb_array_elements(p_timeline) loop
    insert into public.timeline_entries (company_id, entry_type, detail, actor_id)
    values (p_company_id, v_entry ->> 'entry_type', v_entry ->> 'detail', p_actor);
  end loop;
end;
$$;

-- Updates one contact, see apply_company_update. company_id may be set to null.
create function public.apply_contact_update(
  p_contact_id bigint,
  p_fields jsonb default '{}'::jsonb,
  p_timeline jsonb default '[]'::jsonb,
  p_actor bigint default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_entry jsonb;
begin
  perform 1 from public.contacts where id = p_contact_id for update;
  if not found then
    raise exception 'Contact % does not exist', p_contact_id using errcode = 'no_data_found';
  end if;

  update public.contacts set
    first_name = case when p_fields ? 'first_name' then p_fields ->> 'first_name' else first_name end,
    last_name = case when p_fields ? 'last_name' then p_fields ->> 'last_name' else last_name end,
    email = case when p_fields ? 'email' then p_fields ->> 'email' else email end,
    phone = case when p_fields ? 'phone' then p_fields ->> 'phone' else phone end,
    job_title = case when p_fields ? 'job_title' then p_fields ->> 'job_title' else job_title end,
    company_id = case when p_fields ? 'company_id' then (p_fields ->> 'company_id')::bigint else company_id end,
    owner_id = case when p_fields ? 'owner_id' then (p_fields ->> 'owner_id')::bigint else owner_id end
  where id = p_contact_id;

  for v_entry in select * from jsonb_array_elements(p_timeline) loop
    insert into public.timeline_entries (contact_id, entry_type, detail, actor_id)
    values (p_contact_id, v_entry ->> 'entry_type', v_entry ->> 'detail', p_actor);
  end loop;
end;
$$;

revoke execute on function public.apply_company_update(bigint, jsonb, jsonb, bigint) from public, anon, authenticated;
revoke execute on function public.apply_contact_update(bigint, jsonb, jsonb, bigint) from public, anon, authenticated;
grant execute on function public.apply_company_update(bigint, jsonb, jsonb, bigint) to service_role;
grant execute on function public.apply_contact_update(bigint, jsonb, jsonb, bigint) to service_role;

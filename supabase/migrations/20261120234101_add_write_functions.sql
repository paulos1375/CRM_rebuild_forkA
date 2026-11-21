-- Atomic writes for the application.
--
-- The rules (stage gates, closing, reopening, tracked changes) live in the
-- application and are tested there. These functions only apply a finished plan in
-- one transaction, so a stage change can never be half stored: the opportunity,
-- its propositions, its next action, the company promotion and the timeline
-- entries all succeed together or not at all.
--
-- Both functions run as the caller (security invoker) and are executable by
-- service_role only, like every other part of this schema.

-- Applies changes to one opportunity.
--   p_fields           only the keys present are updated, a JSON null clears the column
--   p_propositions     the full new list of proposition ids, or null to leave them alone
--   p_set_next_action  true to change the next action. p_next_action null then removes it
--   p_timeline         array of { record: 'opportunity' | 'company', entry_type, detail }
--   p_promote_company  turn a Prospect company into a Customer
create function public.apply_opportunity_update(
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

-- Adds a note to exactly one company, contact or opportunity, together with its
-- timeline entry. Returns the id of the note.
create function public.add_note(
  p_company_id bigint,
  p_contact_id bigint,
  p_opportunity_id bigint,
  p_text text,
  p_author bigint
)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_id bigint;
  v_created timestamptz;
begin
  insert into public.notes (company_id, contact_id, opportunity_id, text, author_id)
  values (p_company_id, p_contact_id, p_opportunity_id, p_text, p_author)
  returning id, created_at into v_id, v_created;

  insert into public.timeline_entries
    (company_id, contact_id, opportunity_id, entry_type, note_id, actor_id, created_at)
  values (p_company_id, p_contact_id, p_opportunity_id, 'note', v_id, p_author, v_created);

  return v_id;
end;
$$;

revoke execute on function public.apply_opportunity_update(bigint, jsonb, bigint[], boolean, jsonb, jsonb, boolean, bigint)
  from public, anon, authenticated;
revoke execute on function public.add_note(bigint, bigint, bigint, text, bigint)
  from public, anon, authenticated;
grant execute on function public.apply_opportunity_update(bigint, jsonb, bigint[], boolean, jsonb, jsonb, boolean, bigint)
  to service_role;
grant execute on function public.add_note(bigint, bigint, bigint, text, bigint)
  to service_role;

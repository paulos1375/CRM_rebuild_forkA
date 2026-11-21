-- Creating companies, contacts and opportunities.
--
-- Like the earlier write functions, these store a finished plan in one transaction:
-- the record and its "created" timeline entry (and, where it applies, the new
-- company or the link) all succeed together or not at all. The application decides
-- what is allowed. Functions run as the caller (security invoker) and are
-- executable by service_role only.

-- Creates a company and its "created" entry. Returns the new id.
-- p_fields keys: name, website, industry, size, country, city, relationship, owner_id.
create function public.create_company(p_fields jsonb, p_actor bigint)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_id bigint;
begin
  insert into public.companies (name, website, industry, size, country, city, relationship, owner_id, created_by)
  values (
    p_fields ->> 'name',
    p_fields ->> 'website',
    p_fields ->> 'industry',
    p_fields ->> 'size',
    p_fields ->> 'country',
    p_fields ->> 'city',
    coalesce(p_fields ->> 'relationship', 'prospect'),
    (p_fields ->> 'owner_id')::bigint,
    p_actor
  )
  returning id into v_id;

  insert into public.timeline_entries (company_id, entry_type, detail, actor_id)
  values (v_id, 'created', 'Company created', p_actor);

  return v_id;
end;
$$;

-- Creates a contact and its "created" entry, and optionally links it to an
-- opportunity in the same step. The link is only made when the contact's company is
-- the opportunity's company (spec/01, Relations). Returns the new id.
-- p_fields keys: first_name, last_name, email, phone, job_title, company_id, owner_id.
create function public.create_contact(
  p_fields jsonb,
  p_actor bigint,
  p_link_opportunity bigint default null,
  p_link_role text default null
)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_id bigint;
  v_company bigint := (p_fields ->> 'company_id')::bigint;
begin
  if p_link_opportunity is not null then
    perform 1 from public.opportunities where id = p_link_opportunity and company_id = v_company;
    if not found then
      raise exception 'The contact must belong to the company of opportunity %', p_link_opportunity
        using errcode = 'check_violation';
    end if;
  end if;

  insert into public.contacts (first_name, last_name, email, phone, job_title, company_id, owner_id, created_by)
  values (
    p_fields ->> 'first_name',
    p_fields ->> 'last_name',
    p_fields ->> 'email',
    p_fields ->> 'phone',
    p_fields ->> 'job_title',
    v_company,
    (p_fields ->> 'owner_id')::bigint,
    p_actor
  )
  returning id into v_id;

  insert into public.timeline_entries (contact_id, entry_type, detail, actor_id)
  values (v_id, 'created', 'Contact created', p_actor);

  if p_link_opportunity is not null then
    insert into public.opportunity_contacts (opportunity_id, contact_id, role)
    values (p_link_opportunity, v_id, p_link_role);
  end if;

  return v_id;
end;
$$;

-- Creates an opportunity in stage New with its "created" entry. With p_new_company_name
-- the company is created first, as a prospect owned by the actor, with its own
-- "created" entry. Otherwise p_company_id is used. Returns the new opportunity id.
create function public.create_opportunity(
  p_name text,
  p_company_id bigint,
  p_new_company_name text,
  p_owner bigint,
  p_priority text,
  p_actor bigint
)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_company bigint := p_company_id;
  v_id bigint;
begin
  if p_new_company_name is not null then
    v_company := public.create_company(
      jsonb_build_object('name', p_new_company_name, 'owner_id', p_actor),
      p_actor
    );
  end if;

  insert into public.opportunities (name, company_id, owner_id, stage, priority, created_by)
  values (p_name, v_company, p_owner, 'new', p_priority, p_actor)
  returning id into v_id;

  insert into public.timeline_entries (opportunity_id, entry_type, detail, actor_id)
  values (v_id, 'created', 'Opportunity created', p_actor);

  return v_id;
end;
$$;

revoke execute on function public.create_company(jsonb, bigint) from public, anon, authenticated;
revoke execute on function public.create_contact(jsonb, bigint, bigint, text) from public, anon, authenticated;
revoke execute on function public.create_opportunity(text, bigint, text, bigint, text, bigint) from public, anon, authenticated;
grant execute on function public.create_company(jsonb, bigint) to service_role;
grant execute on function public.create_contact(jsonb, bigint, bigint, text) to service_role;
grant execute on function public.create_opportunity(text, bigint, text, bigint, text, bigint) to service_role;

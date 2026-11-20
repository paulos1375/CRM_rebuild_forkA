-- Seed data, see spec/06-seed-requirements.md. All data is fictional.
--
-- Running this file first EMPTIES every table and restarts the ids, so the data
-- is the same every time it is loaded. Dates are relative to today in the
-- Europe/Amsterdam time zone, so overdue and "closed this quarter" stay true
-- whenever the file is run.
--
-- Run it with:
--   npx supabase db query --remote="$DATABASE_URL" -f supabase/seed.sql

begin;

truncate table
  public.timeline_entries, public.notes, public.opportunity_contacts,
  public.opportunity_propositions, public.next_actions, public.opportunities,
  public.contacts, public.companies, public.propositions, public.app_users
  restart identity cascade;

-- Lookup helpers, gone when the session ends.
create function pg_temp.t() returns date language sql as
  $$ select (now() at time zone 'Europe/Amsterdam')::date $$;
create function pg_temp.q() returns date language sql as
  $$ select date_trunc('quarter', (now() at time zone 'Europe/Amsterdam')::date)::date $$;
create function pg_temp.u(i text) returns bigint language sql as
  $$ select id from public.app_users where initials = i $$;
create function pg_temp.c(n text) returns bigint language sql as
  $$ select id from public.companies where name = n $$;
create function pg_temp.ct(l text) returns bigint language sql as
  $$ select id from public.contacts where last_name = l $$;
create function pg_temp.o(n text) returns bigint language sql as
  $$ select id from public.opportunities where name = n $$;
create function pg_temp.p(n text) returns bigint language sql as
  $$ select id from public.propositions where name = n $$;
create function pg_temp.ago(d int) returns timestamptz language sql as
  $$ select now() - make_interval(days => d) $$;

-- Users: the first one is selected on a first visit.
insert into public.app_users (name, initials) values
  ('Sophie de Vries', 'SV'),
  ('Daan Jansen', 'DJ'),
  ('Maaike Bos', 'MB'),
  ('Thomas Visser', 'TV');

insert into public.propositions (name) values
  ('Software Factory'),
  ('Craft Database'),
  ('First Digital Project'),
  ('Digital Transformation');

-- Companies (Harbor and Harbour have similar names on purpose).
insert into public.companies
  (name, website, industry, size, country, city, relationship, owner_id, archived, created_at) values
  ('Brightwave Analytics',   'brightwave.example',  'Data and analytics', '51_200',   'Netherlands', 'Amsterdam', 'customer', pg_temp.u('SV'), false, pg_temp.ago(150)),
  ('Harbor Freight Systems', 'harborfreight.example','Logistics',        '201_1000', 'Netherlands', 'Rotterdam', 'prospect', pg_temp.u('DJ'), false, pg_temp.ago(60)),
  ('Harbour Freight Systems','harbourfreight.example','Logistics',       '51_200',   'Belgium',     'Antwerp',   'prospect', pg_temp.u('MB'), false, pg_temp.ago(70)),
  ('Nordlicht Energie',      'nordlicht.example',   'Energy',            '201_1000', 'Germany',     'Hamburg',   'customer', pg_temp.u('TV'), false, pg_temp.ago(40)),
  ('Kestrel Insurance',      'kestrel.example',     'Insurance',         '1000_plus','Netherlands', 'Utrecht',   'prospect', pg_temp.u('SV'), false, pg_temp.ago(55)),
  ('Lindenhof Care Group',   'lindenhof.example',   'Healthcare',        '201_1000', 'Netherlands', 'Eindhoven', 'customer', pg_temp.u('DJ'), false, pg_temp.ago(210)),
  ('Atlas Retail Partners',  'atlasretail.example', 'Retail',            '1000_plus','Netherlands', 'The Hague', 'prospect', pg_temp.u('MB'), false, pg_temp.ago(90)),
  ('Pinewood Manufacturing', 'pinewood.example',    'Manufacturing',     '51_200',   'Netherlands', 'Zwolle',    'customer', pg_temp.u('SV'), true,  pg_temp.ago(310)),
  ('Quayside Media',         'quayside.example',    'Media',             '11_50',    'Netherlands', 'Groningen', 'prospect', pg_temp.u('TV'), false, pg_temp.ago(95)),
  ('Veldkamp Agro',          'veldkamp.example',    'Agriculture',       '1_10',     'Netherlands', 'Wageningen','prospect', pg_temp.u('DJ'), false, pg_temp.ago(120));

-- Contacts. Joris has no company. Lotte starts at Harbor and moves to Atlas
-- further down. Marit is archived but keeps her role on an opportunity.
insert into public.contacts
  (first_name, last_name, email, phone, job_title, company_id, owner_id, archived, created_at) values
  ('Eva',     'Lindqvist', 'eva.lindqvist@brightwave.example', '+31 20 555 0101', 'CTO',               pg_temp.c('Brightwave Analytics'),   pg_temp.u('SV'), false, pg_temp.ago(145)),
  ('Mark',    'Hoekstra',  'mark.hoekstra@brightwave.example', '+31 20 555 0102', 'Head of Data',      pg_temp.c('Brightwave Analytics'),   pg_temp.u('SV'), false, pg_temp.ago(140)),
  ('Rosa',    'Peeters',   'rosa.peeters@brightwave.example',  null,              'Procurement lead',  pg_temp.c('Brightwave Analytics'),   pg_temp.u('MB'), false, pg_temp.ago(100)),
  ('Jeroen',  'Smit',      'jeroen.smit@harborfreight.example','+31 10 555 0201', 'COO',               pg_temp.c('Harbor Freight Systems'), pg_temp.u('DJ'), false, pg_temp.ago(58)),
  ('Lotte',   'Bakker',    'lotte.bakker@harborfreight.example','+31 10 555 0202','IT manager',        pg_temp.c('Harbor Freight Systems'), pg_temp.u('DJ'), false, pg_temp.ago(57)),
  ('Pieter',  'Kramer',    'pieter.kramer@harbourfreight.example','+32 3 555 0301','Managing director',pg_temp.c('Harbour Freight Systems'),pg_temp.u('MB'), false, pg_temp.ago(68)),
  ('Anouk',   'Mulder',    'anouk.mulder@harbourfreight.example', null,           'Fleet coordinator', pg_temp.c('Harbour Freight Systems'),pg_temp.u('MB'), false, pg_temp.ago(66)),
  ('Katrin',  'Weber',     'katrin.weber@nordlicht.example',   '+49 40 555 0401', 'CIO',               pg_temp.c('Nordlicht Energie'),      pg_temp.u('TV'), false, pg_temp.ago(38)),
  ('Lars',    'Hoffmann',  'lars.hoffmann@nordlicht.example',  null,              'Grid operations',   pg_temp.c('Nordlicht Energie'),      pg_temp.u('TV'), false, pg_temp.ago(36)),
  ('Ingrid',  'Vos',       'ingrid.vos@kestrel.example',       '+31 30 555 0501', 'CIO',               pg_temp.c('Kestrel Insurance'),      pg_temp.u('SV'), false, pg_temp.ago(54)),
  ('Bas',     'Dekker',    'bas.dekker@kestrel.example',       '+31 30 555 0502', 'CTO',               pg_temp.c('Kestrel Insurance'),      pg_temp.u('SV'), false, pg_temp.ago(52)),
  ('Hanneke', 'Dijkstra',  'hanneke.dijkstra@kestrel.example', null,              'COO',               pg_temp.c('Kestrel Insurance'),      pg_temp.u('SV'), false, pg_temp.ago(50)),
  ('Ruud',    'Meijer',    'ruud.meijer@kestrel.example',      '+31 30 555 0504', 'CFO',               pg_temp.c('Kestrel Insurance'),      pg_temp.u('SV'), false, pg_temp.ago(49)),
  ('Sanne',   'Koster',    'sanne.koster@lindenhof.example',   '+31 40 555 0601', 'Director of care',  pg_temp.c('Lindenhof Care Group'),   pg_temp.u('DJ'), false, pg_temp.ago(205)),
  ('Willem',  'Brouwer',   'willem.brouwer@lindenhof.example', null,              'IT lead',           pg_temp.c('Lindenhof Care Group'),   pg_temp.u('DJ'), false, pg_temp.ago(200)),
  ('Floor',   'van Dam',   'floor.vandam@atlasretail.example', '+31 70 555 0701', 'CEO',               pg_temp.c('Atlas Retail Partners'),  pg_temp.u('MB'), false, pg_temp.ago(88)),
  ('Tim',     'Hendriks',  'tim.hendriks@atlasretail.example', null,              'CMO',               pg_temp.c('Atlas Retail Partners'),  pg_temp.u('MB'), false, pg_temp.ago(85)),
  ('Yara',    'Aydin',     'yara.aydin@atlasretail.example',   '+31 70 555 0703', 'Head of digital',   pg_temp.c('Atlas Retail Partners'),  pg_temp.u('MB'), false, pg_temp.ago(84)),
  ('Gerrit',  'Veen',      'gerrit.veen@pinewood.example',     '+31 38 555 0801', 'Plant manager',     pg_temp.c('Pinewood Manufacturing'), pg_temp.u('SV'), false, pg_temp.ago(300)),
  ('Marit',   'Scholten',  'marit.scholten@pinewood.example',  null,              'Operations analyst',pg_temp.c('Pinewood Manufacturing'), pg_temp.u('SV'), true,  pg_temp.ago(295)),
  ('Nina',    'Postma',    'nina.postma@quayside.example',     '+31 50 555 0901', 'Editor in chief',   pg_temp.c('Quayside Media'),         pg_temp.u('TV'), false, pg_temp.ago(92)),
  ('Olaf',    'Wiersma',   'olaf.wiersma@quayside.example',    null,              'Product owner',     pg_temp.c('Quayside Media'),         pg_temp.u('TV'), false, pg_temp.ago(90)),
  ('Henk',    'Boer',      'henk.boer@veldkamp.example',       '+31 317 555 1001','Owner',             pg_temp.c('Veldkamp Agro'),          pg_temp.u('DJ'), false, pg_temp.ago(118)),
  ('Femke',   'Prins',     'femke.prins@veldkamp.example',     null,              'Agronomist',        pg_temp.c('Veldkamp Agro'),          pg_temp.u('DJ'), false, pg_temp.ago(115)),
  ('Joris',   'Kuipers',   'joris.kuipers@freelance.example',  '+31 6 555 1101',  'Independent consultant',null,                            pg_temp.u('MB'), false, pg_temp.ago(30));

-- Opportunities, across all six stages.
insert into public.opportunities
  (name, company_id, owner_id, stage, priority, deal_value, expected_close_date,
   project_start_date, project_end_date, win_percentage, closing_reason, closed_date, archived, created_at) values
  -- New
  ('Brightwave data platform refresh', pg_temp.c('Brightwave Analytics'),    pg_temp.u('SV'), 'new', 'medium', null, null, null, null, null, null, null, false, pg_temp.ago(12)),
  ('Harbor Freight portal discovery',  pg_temp.c('Harbor Freight Systems'),  pg_temp.u('DJ'), 'new', 'low',    null, null, null, null, null, null, null, false, pg_temp.ago(30)),
  ('Atlas Retail checkout rebuild',    pg_temp.c('Atlas Retail Partners'),   pg_temp.u('MB'), 'new', 'high',   null, null, null, null, null, null, null, false, pg_temp.ago(4)),
  -- Qualified
  ('Kestrel claims modernisation',     pg_temp.c('Kestrel Insurance'),       pg_temp.u('SV'), 'qualified', 'high',   null, pg_temp.t() + 60, null, null, null, null, null, false, pg_temp.ago(25)),
  ('Quayside content platform',        pg_temp.c('Quayside Media'),          pg_temp.u('TV'), 'qualified', 'medium', null, pg_temp.t() + 45, null, null, null, null, null, false, pg_temp.ago(40)),
  ('Veldkamp farm data pipeline',      pg_temp.c('Veldkamp Agro'),           pg_temp.u('DJ'), 'qualified', 'low',    null, pg_temp.t() - 10, null, null, null, null, null, false, pg_temp.ago(70)),
  ('Nordlicht grid reporting',         pg_temp.c('Nordlicht Energie'),       pg_temp.u('TV'), 'qualified', 'medium', null, pg_temp.t() + 75, null, null, null, null, null, false, pg_temp.ago(18)),
  -- Proposal
  ('Lindenhof scheduling system',      pg_temp.c('Lindenhof Care Group'),    pg_temp.u('DJ'), 'proposal', 'high',   180000, pg_temp.t() + 30, pg_temp.t() + 90, pg_temp.t() + 270, null, null, null, false, pg_temp.ago(55)),
  ('Kestrel broker portal',            pg_temp.c('Kestrel Insurance'),       pg_temp.u('SV'), 'proposal', 'medium',  95000, pg_temp.t() + 40, pg_temp.t() + 60, pg_temp.t() + 150, null, null, null, false, pg_temp.ago(48)),
  ('Brightwave BI embedded analytics', pg_temp.c('Brightwave Analytics'),    pg_temp.u('MB'), 'proposal', 'low',     48000, pg_temp.t() + 25, pg_temp.t() + 45, pg_temp.t() + 100, null, null, null, false, pg_temp.ago(35)),
  -- Negotiation
  ('Atlas Retail loyalty app',         pg_temp.c('Atlas Retail Partners'),   pg_temp.u('MB'), 'negotiation', 'high',   320000, pg_temp.t() + 20, pg_temp.t() + 50, pg_temp.t() + 230, 70, null, null, false, pg_temp.ago(80)),
  ('Harbour Freight fleet tracking',   pg_temp.c('Harbour Freight Systems'), pg_temp.u('MB'), 'negotiation', 'medium', 140000, pg_temp.t() + 35, pg_temp.t() + 70, pg_temp.t() + 190, 40, null, null, false, pg_temp.ago(65)),
  -- Won: one closed this quarter, two in earlier quarters
  ('Brightwave data lake',             pg_temp.c('Brightwave Analytics'),    pg_temp.u('SV'), 'won', 'high',   210000, greatest(pg_temp.t() - 5, pg_temp.q()), pg_temp.t() + 30, pg_temp.t() + 200, null, 'expertise_or_references', greatest(pg_temp.t() - 5, pg_temp.q()), false, pg_temp.ago(120)),
  ('Lindenhof patient app',            pg_temp.c('Lindenhof Care Group'),    pg_temp.u('DJ'), 'won', 'medium', 120000, pg_temp.q() - 25, pg_temp.q() + 20, pg_temp.t() + 60, null, 'relationship', pg_temp.q() - 25, false, pg_temp.ago(200)),
  ('Pinewood plant dashboards',        pg_temp.c('Pinewood Manufacturing'),  pg_temp.u('SV'), 'won', 'medium',  75000, pg_temp.q() - 60, pg_temp.q() - 40, pg_temp.q() + 10, null, 'solution_fit', pg_temp.q() - 60, false, pg_temp.ago(260)),
  -- Lost: one closed this quarter, one earlier, one archived
  ('Quayside subscriber CRM',          pg_temp.c('Quayside Media'),          pg_temp.u('TV'), 'lost', 'medium',  60000, greatest(pg_temp.t() - 2, pg_temp.q()), null, null, null, 'no_budget', greatest(pg_temp.t() - 2, pg_temp.q()), false, pg_temp.ago(90)),
  ('Pinewood supply chain visibility', pg_temp.c('Pinewood Manufacturing'),  pg_temp.u('DJ'), 'lost', 'low',     90000, pg_temp.q() - 100, null, null, null, 'timing', pg_temp.q() - 100, false, pg_temp.ago(300)),
  -- Reopened: it was lost and is open again, see the timeline below
  ('Veldkamp irrigation sensors',      pg_temp.c('Veldkamp Agro'),           pg_temp.u('DJ'), 'qualified', 'medium', null, pg_temp.t() + 50, null, null, null, null, null, false, pg_temp.ago(110)),
  ('Nordlicht smart metering',         pg_temp.c('Nordlicht Energie'),       pg_temp.u('TV'), 'new', 'high', null, null, null, null, null, null, null, false, pg_temp.ago(9)),
  ('Atlas legacy migration',           pg_temp.c('Atlas Retail Partners'),   pg_temp.u('MB'), 'lost', 'low',     55000, pg_temp.q() - 45, null, null, null, 'stalled_or_no_decision', pg_temp.q() - 45, true, pg_temp.ago(330));

update public.companies set created_by = owner_id;
update public.contacts set created_by = owner_id;
update public.opportunities set created_by = owner_id;

-- Propositions
insert into public.opportunity_propositions (opportunity_id, proposition_id) values
  (pg_temp.o('Kestrel claims modernisation'),     pg_temp.p('Software Factory')),
  (pg_temp.o('Kestrel claims modernisation'),     pg_temp.p('Digital Transformation')),
  (pg_temp.o('Quayside content platform'),        pg_temp.p('First Digital Project')),
  (pg_temp.o('Veldkamp farm data pipeline'),      pg_temp.p('Craft Database')),
  (pg_temp.o('Nordlicht grid reporting'),         pg_temp.p('Craft Database')),
  (pg_temp.o('Lindenhof scheduling system'),      pg_temp.p('Software Factory')),
  (pg_temp.o('Kestrel broker portal'),            pg_temp.p('Software Factory')),
  (pg_temp.o('Brightwave BI embedded analytics'), pg_temp.p('Craft Database')),
  (pg_temp.o('Atlas Retail loyalty app'),         pg_temp.p('Software Factory')),
  (pg_temp.o('Atlas Retail loyalty app'),         pg_temp.p('First Digital Project')),
  (pg_temp.o('Harbour Freight fleet tracking'),   pg_temp.p('Digital Transformation')),
  (pg_temp.o('Brightwave data lake'),             pg_temp.p('Craft Database')),
  (pg_temp.o('Brightwave data lake'),             pg_temp.p('Digital Transformation')),
  (pg_temp.o('Lindenhof patient app'),            pg_temp.p('Software Factory')),
  (pg_temp.o('Pinewood plant dashboards'),        pg_temp.p('Craft Database')),
  (pg_temp.o('Quayside subscriber CRM'),          pg_temp.p('First Digital Project')),
  (pg_temp.o('Pinewood supply chain visibility'), pg_temp.p('Digital Transformation')),
  (pg_temp.o('Veldkamp irrigation sensors'),      pg_temp.p('First Digital Project')),
  (pg_temp.o('Atlas legacy migration'),           pg_temp.p('Software Factory'));

-- Next actions. Overdue: portal discovery, farm data pipeline, scheduling
-- system, and the closed patient app. None: platform refresh, content
-- platform, broker portal, smart metering.
insert into public.next_actions (opportunity_id, type, due_date, note) values
  (pg_temp.o('Harbor Freight portal discovery'),  'follow_up',           pg_temp.t() - 3, 'Ask whether the IT manager has reviewed the discovery notes.'),
  (pg_temp.o('Atlas Retail checkout rebuild'),    'schedule_meeting',    pg_temp.t() + 5, null),
  (pg_temp.o('Kestrel claims modernisation'),     'call_decision_maker', pg_temp.t() + 2, null),
  (pg_temp.o('Veldkamp farm data pipeline'),      'prepare_for_meeting', pg_temp.t() - 6, null),
  (pg_temp.o('Nordlicht grid reporting'),         'send_proposal',       pg_temp.t() + 9, null),
  (pg_temp.o('Lindenhof scheduling system'),      'follow_up',           pg_temp.t() - 1, 'Check the questions on the planning section.'),
  (pg_temp.o('Brightwave BI embedded analytics'), 'follow_up',           pg_temp.t() + 4, null),
  (pg_temp.o('Atlas Retail loyalty app'),         'call_decision_maker', pg_temp.t() + 1, null),
  (pg_temp.o('Harbour Freight fleet tracking'),   'prepare_for_meeting', pg_temp.t() + 3, null),
  (pg_temp.o('Brightwave data lake'),             'prepare_for_meeting', pg_temp.t() + 7, 'Prepare the project kick-off presentation.'),
  (pg_temp.o('Lindenhof patient app'),            'follow_up',           pg_temp.t() - 4, 'Check how the first release is going.'),
  (pg_temp.o('Quayside subscriber CRM'),          'follow_up',           pg_temp.t() + 60, 'Check back after the next budget round.'),
  (pg_temp.o('Veldkamp irrigation sensors'),      'schedule_meeting',    pg_temp.t() + 6, null);

-- Contacts on opportunities. Kestrel has three decision makers. Atlas loyalty
-- has several roles. Marit is archived and still on the Pinewood win.
insert into public.opportunity_contacts (opportunity_id, contact_id, role) values
  (pg_temp.o('Kestrel claims modernisation'),     pg_temp.ct('Vos'),        'decision_maker'),
  (pg_temp.o('Kestrel claims modernisation'),     pg_temp.ct('Dekker'),     'decision_maker'),
  (pg_temp.o('Kestrel claims modernisation'),     pg_temp.ct('Dijkstra'),   'decision_maker'),
  (pg_temp.o('Kestrel claims modernisation'),     pg_temp.ct('Meijer'),     'budget_holder'),
  (pg_temp.o('Atlas Retail loyalty app'),         pg_temp.ct('van Dam'),    'decision_maker'),
  (pg_temp.o('Atlas Retail loyalty app'),         pg_temp.ct('Hendriks'),   'influencer'),
  (pg_temp.o('Atlas Retail loyalty app'),         pg_temp.ct('Aydin'),      'champion'),
  (pg_temp.o('Harbour Freight fleet tracking'),   pg_temp.ct('Kramer'),     'decision_maker'),
  (pg_temp.o('Harbour Freight fleet tracking'),   pg_temp.ct('Mulder'),     'user'),
  (pg_temp.o('Harbor Freight portal discovery'),  pg_temp.ct('Smit'),       'decision_maker'),
  (pg_temp.o('Harbor Freight portal discovery'),  pg_temp.ct('Bakker'),     'champion'),
  (pg_temp.o('Brightwave data lake'),             pg_temp.ct('Lindqvist'),  'decision_maker'),
  (pg_temp.o('Brightwave data lake'),             pg_temp.ct('Hoekstra'),   'champion'),
  (pg_temp.o('Brightwave data lake'),             pg_temp.ct('Peeters'),    'budget_holder'),
  (pg_temp.o('Brightwave BI embedded analytics'), pg_temp.ct('Hoekstra'),   'champion'),
  (pg_temp.o('Lindenhof scheduling system'),      pg_temp.ct('Koster'),     'decision_maker'),
  (pg_temp.o('Lindenhof scheduling system'),      pg_temp.ct('Brouwer'),    'user'),
  (pg_temp.o('Pinewood plant dashboards'),        pg_temp.ct('Veen'),       'decision_maker'),
  (pg_temp.o('Pinewood plant dashboards'),        pg_temp.ct('Scholten'),   'influencer'),
  (pg_temp.o('Veldkamp farm data pipeline'),      pg_temp.ct('Boer'),       'decision_maker'),
  (pg_temp.o('Quayside content platform'),        pg_temp.ct('Postma'),     'decision_maker'),
  (pg_temp.o('Nordlicht grid reporting'),         pg_temp.ct('Weber'),      'decision_maker');

-- Lotte changes company. Her link on the Harbor Freight opportunity stays.
update public.contacts set company_id = pg_temp.c('Atlas Retail Partners') where last_name = 'Bakker';

-- Notes (each also gets a timeline entry further down)
insert into public.notes (company_id, contact_id, opportunity_id, text, author_id, created_at, updated_at) values
  (null, null, pg_temp.o('Atlas Retail loyalty app'), 'Floor wants a fixed-price option for phase one. Revisit pricing before the next call.', pg_temp.u('MB'), pg_temp.ago(8), pg_temp.ago(8)),
  (null, null, pg_temp.o('Kestrel claims modernisation'), 'Three people share the final say here. Align on one summary before the proposal.', pg_temp.u('SV'), pg_temp.ago(6), pg_temp.ago(6)),
  (pg_temp.c('Kestrel Insurance'), null, null, 'Ingrid is the preferred contact. Bas prefers email over calls.', pg_temp.u('SV'), pg_temp.ago(20), pg_temp.ago(20)),
  (null, pg_temp.ct('Bakker'), null, 'Moved to Atlas Retail. Still the best route to the Harbor Freight fleet team.', pg_temp.u('DJ'), pg_temp.ago(10), pg_temp.ago(10)),
  (null, null, pg_temp.o('Veldkamp farm data pipeline'), 'The expected close date has passed. Waiting for budget confirmation.', pg_temp.u('DJ'), pg_temp.ago(3), pg_temp.ago(3)),
  (pg_temp.c('Harbour Freight Systems'), null, null, 'Not the same company as Harbor Freight Systems. Check before creating anything new.', pg_temp.u('MB'), pg_temp.ago(30), pg_temp.ago(30));

-- Timeline: created entries for every record
insert into public.timeline_entries (company_id, entry_type, detail, actor_id, created_at)
  select id, 'created', 'Company created', owner_id, created_at from public.companies;
insert into public.timeline_entries (contact_id, entry_type, detail, actor_id, created_at)
  select id, 'created', 'Contact created', owner_id, created_at from public.contacts;
insert into public.timeline_entries (opportunity_id, entry_type, detail, actor_id, created_at)
  select id, 'created', 'Opportunity created', owner_id, created_at from public.opportunities;

-- Timeline: one stage change for every opportunity that moved past New
insert into public.timeline_entries (opportunity_id, entry_type, detail, actor_id, created_at)
  select id, 'stage_changed',
         'Stage changed to ' || case stage when 'qualified' then 'Qualified' when 'proposal' then 'Proposal'
           when 'negotiation' then 'Negotiation' when 'won' then 'Won' when 'lost' then 'Lost' end,
         owner_id,
         case when closed_date is not null then closed_date::timestamptz else created_at + interval '6 days' end
  from public.opportunities where stage <> 'new';

-- Timeline: the notes
insert into public.timeline_entries (company_id, contact_id, opportunity_id, entry_type, note_id, actor_id, created_at)
  select company_id, contact_id, opportunity_id, 'note', id, author_id, created_at from public.notes;

-- Timeline: the rest
insert into public.timeline_entries (company_id, contact_id, opportunity_id, entry_type, detail, actor_id, created_at) values
  -- A completed next action with an outcome note
  (null, null, pg_temp.o('Atlas Retail loyalty app'), 'next_action_completed',
    'Call decision maker completed. Outcome: Floor agreed to a revised scope, pricing review is next.', pg_temp.u('MB'), pg_temp.ago(14)),
  (null, null, pg_temp.o('Lindenhof scheduling system'), 'next_action_completed',
    'Schedule meeting completed. Outcome: Walkthrough held with Sanne and Willem.', pg_temp.u('DJ'), pg_temp.ago(21)),
  -- Tracked changes
  (null, null, pg_temp.o('Atlas Retail loyalty app'), 'deal_value_changed',
    'Deal value changed from €280,000 to €320,000', pg_temp.u('MB'), pg_temp.ago(15)),
  (null, null, pg_temp.o('Kestrel broker portal'), 'owner_changed',
    'Owner changed from Daan Jansen to Sophie de Vries', pg_temp.u('SV'), pg_temp.ago(22)),
  (null, null, pg_temp.o('Brightwave data lake'), 'next_action_changed',
    'Next action set: Prepare for meeting, due in 7 days', pg_temp.u('SV'), pg_temp.ago(4)),
  -- Reopened: lost, then back to Qualified
  (null, null, pg_temp.o('Veldkamp irrigation sensors'), 'stage_changed',
    'Stage changed to Lost. Closing reason: Stalled or no decision', pg_temp.u('DJ'), pg_temp.ago(45)),
  (null, null, pg_temp.o('Veldkamp irrigation sensors'), 'reopened',
    'Reopened and moved back to Qualified', pg_temp.u('DJ'), pg_temp.ago(12)),
  -- Customers because of a won opportunity
  (pg_temp.c('Brightwave Analytics'), null, null, 'relationship_promoted',
    'Became a Customer after the opportunity "Brightwave data lake" was won', pg_temp.u('SV'), greatest(pg_temp.t() - 5, pg_temp.q())::timestamptz),
  (pg_temp.c('Lindenhof Care Group'), null, null, 'relationship_promoted',
    'Became a Customer after the opportunity "Lindenhof patient app" was won', pg_temp.u('DJ'), (pg_temp.q() - 25)::timestamptz),
  (pg_temp.c('Pinewood Manufacturing'), null, null, 'relationship_promoted',
    'Became a Customer after the opportunity "Pinewood plant dashboards" was won', pg_temp.u('SV'), (pg_temp.q() - 60)::timestamptz),
  -- A contact who changed company
  (null, pg_temp.ct('Bakker'), null, 'company_changed',
    'Company changed from Harbor Freight Systems to Atlas Retail Partners', pg_temp.u('DJ'), pg_temp.ago(10)),
  -- Archived records
  (pg_temp.c('Pinewood Manufacturing'), null, null, 'archived', 'Company archived', pg_temp.u('SV'), pg_temp.ago(25)),
  (null, pg_temp.ct('Scholten'), null, 'archived', 'Contact archived', pg_temp.u('SV'), pg_temp.ago(40)),
  (null, null, pg_temp.o('Atlas legacy migration'), 'archived', 'Opportunity archived', pg_temp.u('MB'), pg_temp.ago(35));

commit;

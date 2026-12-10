-- Seed data, see spec/06-seed-requirements.md. The company names and websites are real
-- Fortune 500 companies, so logos can be looked up. Everything else is fictional.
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
  public.contacts, public.companies, public.propositions, public.app_users,
  public.process_tasks, public.processes, public.role_need_items, public.role_needs, public.projects,
  public.employee_levels, public.employees, public.items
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

-- Skills and technologies: the starting lists of spec/09. No employees are seeded.
insert into public.items (name, kind) values
  ('Business analysis', 'skill'), ('Digital transformation', 'skill'), ('Software development', 'skill'),
  ('AI-driven development', 'skill'), ('Architecture', 'skill'), ('Testing', 'skill'),
  ('Cloud and infrastructure', 'skill'), ('Security', 'skill'), ('Project management', 'skill'),
  ('UX design', 'skill'),
  ('Azure', 'technology'), ('AWS', 'technology'), ('Google Cloud Platform', 'technology'),
  ('OutSystems', 'technology'), ('Mendix', 'technology');


-- Companies. FedEx and FedEx Freight have similar names on purpose.
insert into public.companies
  (name, website, industry, size, country, city, relationship, owner_id, archived, created_at) values
  ('Salesforce',             'salesforce.com',      'Software',          '1000_plus', 'United States', 'San Francisco', 'customer', pg_temp.u('SV'), false, pg_temp.ago(150)),
  ('FedEx',                  'fedex.com',           'Logistics',         '1000_plus', 'United States', 'Memphis',       'prospect', pg_temp.u('DJ'), false, pg_temp.ago(60)),
  ('FedEx Freight',          'fedex.com',           'Logistics',         '1000_plus', 'United States', 'Harrison',      'prospect', pg_temp.u('MB'), false, pg_temp.ago(70)),
  ('Chevron',                'chevron.com',         'Energy',            '1000_plus', 'United States', 'Houston',       'customer', pg_temp.u('TV'), false, pg_temp.ago(40)),
  ('MetLife',                'metlife.com',         'Insurance',         '1000_plus', 'United States', 'New York',      'prospect', pg_temp.u('SV'), false, pg_temp.ago(55)),
  ('CVS Health',             'cvshealth.com',       'Healthcare',        '1000_plus', 'United States', 'Woonsocket',    'customer', pg_temp.u('DJ'), false, pg_temp.ago(210)),
  ('Target',                 'target.com',          'Retail',            '1000_plus', 'United States', 'Minneapolis',   'prospect', pg_temp.u('MB'), false, pg_temp.ago(90)),
  ('Caterpillar',            'caterpillar.com',     'Manufacturing',     '1000_plus', 'United States', 'Irving',        'customer', pg_temp.u('SV'), true,  pg_temp.ago(310)),
  ('Comcast',                'comcast.com',         'Media',             '1000_plus', 'United States', 'Philadelphia',  'prospect', pg_temp.u('TV'), false, pg_temp.ago(95)),
  ('Archer Daniels Midland', 'adm.com',             'Agriculture',       '1000_plus', 'United States', 'Chicago',       'prospect', pg_temp.u('DJ'), false, pg_temp.ago(120));

-- Contacts. Joris has no company. Lotte starts at FedEx and moves to Target
-- further down. Marit is archived but keeps her role on an opportunity.
insert into public.contacts
  (first_name, last_name, email, phone, job_title, company_id, owner_id, archived, created_at) values
  ('Eva',     'Lindqvist', 'eva.lindqvist@salesforce.example', '+31 20 555 0101', 'CTO',               pg_temp.c('Salesforce'),   pg_temp.u('SV'), false, pg_temp.ago(145)),
  ('Mark',    'Hoekstra',  'mark.hoekstra@salesforce.example', '+31 20 555 0102', 'Head of Data',      pg_temp.c('Salesforce'),   pg_temp.u('SV'), false, pg_temp.ago(140)),
  ('Rosa',    'Peeters',   'rosa.peeters@salesforce.example',  null,              'Procurement lead',  pg_temp.c('Salesforce'),   pg_temp.u('MB'), false, pg_temp.ago(100)),
  ('Jeroen',  'Smit',      'jeroen.smit@fedex.example','+31 10 555 0201', 'COO',               pg_temp.c('FedEx'), pg_temp.u('DJ'), false, pg_temp.ago(58)),
  ('Lotte',   'Bakker',    'lotte.bakker@fedex.example','+31 10 555 0202','IT manager',        pg_temp.c('FedEx'), pg_temp.u('DJ'), false, pg_temp.ago(57)),
  ('Pieter',  'Kramer',    'pieter.kramer@fedexfreight.example','+32 3 555 0301','Managing director',pg_temp.c('FedEx Freight'),pg_temp.u('MB'), false, pg_temp.ago(68)),
  ('Anouk',   'Mulder',    'anouk.mulder@fedexfreight.example', null,           'Fleet coordinator', pg_temp.c('FedEx Freight'),pg_temp.u('MB'), false, pg_temp.ago(66)),
  ('Katrin',  'Weber',     'katrin.weber@chevron.example',   '+49 40 555 0401', 'CIO',               pg_temp.c('Chevron'),      pg_temp.u('TV'), false, pg_temp.ago(38)),
  ('Lars',    'Hoffmann',  'lars.hoffmann@chevron.example',  null,              'Grid operations',   pg_temp.c('Chevron'),      pg_temp.u('TV'), false, pg_temp.ago(36)),
  ('Ingrid',  'Vos',       'ingrid.vos@metlife.example',       '+31 30 555 0501', 'CIO',               pg_temp.c('MetLife'),      pg_temp.u('SV'), false, pg_temp.ago(54)),
  ('Bas',     'Dekker',    'bas.dekker@metlife.example',       '+31 30 555 0502', 'CTO',               pg_temp.c('MetLife'),      pg_temp.u('SV'), false, pg_temp.ago(52)),
  ('Hanneke', 'Dijkstra',  'hanneke.dijkstra@metlife.example', null,              'COO',               pg_temp.c('MetLife'),      pg_temp.u('SV'), false, pg_temp.ago(50)),
  ('Ruud',    'Meijer',    'ruud.meijer@metlife.example',      '+31 30 555 0504', 'CFO',               pg_temp.c('MetLife'),      pg_temp.u('SV'), false, pg_temp.ago(49)),
  ('Sanne',   'Koster',    'sanne.koster@cvshealth.example',   '+31 40 555 0601', 'Director of care',  pg_temp.c('CVS Health'),   pg_temp.u('DJ'), false, pg_temp.ago(205)),
  ('Willem',  'Brouwer',   'willem.brouwer@cvshealth.example', null,              'IT lead',           pg_temp.c('CVS Health'),   pg_temp.u('DJ'), false, pg_temp.ago(200)),
  ('Floor',   'van Dam',   'floor.vandam@target.example', '+31 70 555 0701', 'CEO',               pg_temp.c('Target'),  pg_temp.u('MB'), false, pg_temp.ago(88)),
  ('Tim',     'Hendriks',  'tim.hendriks@target.example', null,              'CMO',               pg_temp.c('Target'),  pg_temp.u('MB'), false, pg_temp.ago(85)),
  ('Yara',    'Aydin',     'yara.aydin@target.example',   '+31 70 555 0703', 'Head of digital',   pg_temp.c('Target'),  pg_temp.u('MB'), false, pg_temp.ago(84)),
  ('Gerrit',  'Veen',      'gerrit.veen@caterpillar.example',     '+31 38 555 0801', 'Plant manager',     pg_temp.c('Caterpillar'), pg_temp.u('SV'), false, pg_temp.ago(300)),
  ('Marit',   'Scholten',  'marit.scholten@caterpillar.example',  null,              'Operations analyst',pg_temp.c('Caterpillar'), pg_temp.u('SV'), true,  pg_temp.ago(295)),
  ('Nina',    'Postma',    'nina.postma@comcast.example',     '+31 50 555 0901', 'Editor in chief',   pg_temp.c('Comcast'),         pg_temp.u('TV'), false, pg_temp.ago(92)),
  ('Olaf',    'Wiersma',   'olaf.wiersma@comcast.example',    null,              'Product owner',     pg_temp.c('Comcast'),         pg_temp.u('TV'), false, pg_temp.ago(90)),
  ('Henk',    'Boer',      'henk.boer@adm.example',       '+31 317 555 1001','Owner',             pg_temp.c('Archer Daniels Midland'),          pg_temp.u('DJ'), false, pg_temp.ago(118)),
  ('Femke',   'Prins',     'femke.prins@adm.example',     null,              'Agronomist',        pg_temp.c('Archer Daniels Midland'),          pg_temp.u('DJ'), false, pg_temp.ago(115)),
  ('Joris',   'Kuipers',   'joris.kuipers@freelance.example',  '+31 6 555 1101',  'Independent consultant',null,                            pg_temp.u('MB'), false, pg_temp.ago(30));

-- Opportunities, across all six stages.
insert into public.opportunities
  (name, company_id, owner_id, stage, priority, deal_value, expected_close_date,
   project_start_date, project_end_date, win_percentage, closing_reason, closed_date, archived, created_at) values
  -- New
  ('Salesforce data platform refresh', pg_temp.c('Salesforce'),    pg_temp.u('SV'), 'new', 'medium', null, null, null, null, null, null, null, false, pg_temp.ago(12)),
  ('FedEx portal discovery',  pg_temp.c('FedEx'),  pg_temp.u('DJ'), 'new', 'low',    null, null, null, null, null, null, null, false, pg_temp.ago(30)),
  ('Target checkout rebuild',    pg_temp.c('Target'),   pg_temp.u('MB'), 'new', 'high',   null, null, null, null, null, null, null, false, pg_temp.ago(4)),
  -- Qualified
  ('MetLife claims modernisation',     pg_temp.c('MetLife'),       pg_temp.u('SV'), 'qualified', 'high',   null, pg_temp.t() + 60, null, null, null, null, null, false, pg_temp.ago(25)),
  ('Comcast content platform',        pg_temp.c('Comcast'),          pg_temp.u('TV'), 'qualified', 'medium', null, pg_temp.t() + 45, null, null, null, null, null, false, pg_temp.ago(40)),
  ('ADM farm data pipeline',      pg_temp.c('Archer Daniels Midland'),           pg_temp.u('DJ'), 'qualified', 'low',    null, pg_temp.t() - 10, null, null, null, null, null, false, pg_temp.ago(70)),
  ('Chevron grid reporting',         pg_temp.c('Chevron'),       pg_temp.u('TV'), 'qualified', 'medium', null, pg_temp.t() + 75, null, null, null, null, null, false, pg_temp.ago(18)),
  -- Proposal
  ('CVS Health scheduling system',      pg_temp.c('CVS Health'),    pg_temp.u('DJ'), 'proposal', 'high',   180000, pg_temp.t() + 30, pg_temp.t() + 90, pg_temp.t() + 270, null, null, null, false, pg_temp.ago(55)),
  ('MetLife broker portal',            pg_temp.c('MetLife'),       pg_temp.u('SV'), 'proposal', 'medium',  95000, pg_temp.t() + 40, pg_temp.t() + 60, pg_temp.t() + 150, null, null, null, false, pg_temp.ago(48)),
  ('Salesforce BI embedded analytics', pg_temp.c('Salesforce'),    pg_temp.u('MB'), 'proposal', 'low',     48000, pg_temp.t() + 25, pg_temp.t() + 45, pg_temp.t() + 100, null, null, null, false, pg_temp.ago(35)),
  -- Negotiation
  ('Target loyalty app',         pg_temp.c('Target'),   pg_temp.u('MB'), 'negotiation', 'high',   320000, pg_temp.t() + 20, pg_temp.t() + 50, pg_temp.t() + 230, 70, null, null, false, pg_temp.ago(80)),
  ('FedEx Freight fleet tracking',   pg_temp.c('FedEx Freight'), pg_temp.u('MB'), 'negotiation', 'medium', 140000, pg_temp.t() + 35, pg_temp.t() + 70, pg_temp.t() + 190, 40, null, null, false, pg_temp.ago(65)),
  -- Won: one closed this quarter, two in earlier quarters
  ('Salesforce data lake',             pg_temp.c('Salesforce'),    pg_temp.u('SV'), 'won', 'high',   210000, greatest(pg_temp.t() - 5, pg_temp.q()), pg_temp.t() + 30, pg_temp.t() + 200, null, 'expertise_or_references', greatest(pg_temp.t() - 5, pg_temp.q()), false, pg_temp.ago(120)),
  ('CVS Health patient app',            pg_temp.c('CVS Health'),    pg_temp.u('DJ'), 'won', 'medium', 120000, pg_temp.q() - 25, pg_temp.q() + 20, pg_temp.t() + 60, null, 'relationship', pg_temp.q() - 25, false, pg_temp.ago(200)),
  ('Caterpillar plant dashboards',        pg_temp.c('Caterpillar'),  pg_temp.u('SV'), 'won', 'medium',  75000, pg_temp.q() - 60, pg_temp.q() - 40, pg_temp.q() + 10, null, 'solution_fit', pg_temp.q() - 60, false, pg_temp.ago(260)),
  -- Lost: one closed this quarter, one earlier, one archived
  ('Comcast subscriber CRM',          pg_temp.c('Comcast'),          pg_temp.u('TV'), 'lost', 'medium',  60000, greatest(pg_temp.t() - 2, pg_temp.q()), null, null, null, 'no_budget', greatest(pg_temp.t() - 2, pg_temp.q()), false, pg_temp.ago(90)),
  ('Caterpillar supply chain visibility', pg_temp.c('Caterpillar'),  pg_temp.u('DJ'), 'lost', 'low',     90000, pg_temp.q() - 100, null, null, null, 'timing', pg_temp.q() - 100, false, pg_temp.ago(300)),
  -- Reopened: it was lost and is open again, see the timeline below
  ('ADM irrigation sensors',      pg_temp.c('Archer Daniels Midland'),           pg_temp.u('DJ'), 'qualified', 'medium', null, pg_temp.t() + 50, null, null, null, null, null, false, pg_temp.ago(110)),
  ('Chevron smart metering',         pg_temp.c('Chevron'),       pg_temp.u('TV'), 'new', 'high', null, null, null, null, null, null, null, false, pg_temp.ago(9)),
  ('Target legacy migration',           pg_temp.c('Target'),   pg_temp.u('MB'), 'lost', 'low',     55000, pg_temp.q() - 45, null, null, null, 'stalled_or_no_decision', pg_temp.q() - 45, true, pg_temp.ago(330));

update public.companies set created_by = owner_id;
update public.contacts set created_by = owner_id;
update public.opportunities set created_by = owner_id;

-- Propositions
insert into public.opportunity_propositions (opportunity_id, proposition_id) values
  (pg_temp.o('MetLife claims modernisation'),     pg_temp.p('Software Factory')),
  (pg_temp.o('MetLife claims modernisation'),     pg_temp.p('Digital Transformation')),
  (pg_temp.o('Comcast content platform'),        pg_temp.p('First Digital Project')),
  (pg_temp.o('ADM farm data pipeline'),      pg_temp.p('Craft Database')),
  (pg_temp.o('Chevron grid reporting'),         pg_temp.p('Craft Database')),
  (pg_temp.o('CVS Health scheduling system'),      pg_temp.p('Software Factory')),
  (pg_temp.o('MetLife broker portal'),            pg_temp.p('Software Factory')),
  (pg_temp.o('Salesforce BI embedded analytics'), pg_temp.p('Craft Database')),
  (pg_temp.o('Target loyalty app'),         pg_temp.p('Software Factory')),
  (pg_temp.o('Target loyalty app'),         pg_temp.p('First Digital Project')),
  (pg_temp.o('FedEx Freight fleet tracking'),   pg_temp.p('Digital Transformation')),
  (pg_temp.o('Salesforce data lake'),             pg_temp.p('Craft Database')),
  (pg_temp.o('Salesforce data lake'),             pg_temp.p('Digital Transformation')),
  (pg_temp.o('CVS Health patient app'),            pg_temp.p('Software Factory')),
  (pg_temp.o('Caterpillar plant dashboards'),        pg_temp.p('Craft Database')),
  (pg_temp.o('Comcast subscriber CRM'),          pg_temp.p('First Digital Project')),
  (pg_temp.o('Caterpillar supply chain visibility'), pg_temp.p('Digital Transformation')),
  (pg_temp.o('ADM irrigation sensors'),      pg_temp.p('First Digital Project')),
  (pg_temp.o('Target legacy migration'),           pg_temp.p('Software Factory'));

-- Next actions. Overdue: portal discovery, farm data pipeline, scheduling
-- system, and the closed patient app. None: platform refresh, content
-- platform, broker portal, smart metering.
insert into public.next_actions (opportunity_id, type, due_date, note) values
  (pg_temp.o('FedEx portal discovery'),  'follow_up',           pg_temp.t() - 3, 'Ask whether the IT manager has reviewed the discovery notes.'),
  (pg_temp.o('Target checkout rebuild'),    'schedule_meeting',    pg_temp.t() + 5, null),
  (pg_temp.o('MetLife claims modernisation'),     'call_decision_maker', pg_temp.t() + 2, null),
  (pg_temp.o('ADM farm data pipeline'),      'prepare_for_meeting', pg_temp.t() - 6, null),
  (pg_temp.o('Chevron grid reporting'),         'send_proposal',       pg_temp.t() + 9, null),
  (pg_temp.o('CVS Health scheduling system'),      'follow_up',           pg_temp.t() - 1, 'Check the questions on the planning section.'),
  (pg_temp.o('Salesforce BI embedded analytics'), 'follow_up',           pg_temp.t() + 4, null),
  (pg_temp.o('Target loyalty app'),         'call_decision_maker', pg_temp.t() + 1, null),
  (pg_temp.o('FedEx Freight fleet tracking'),   'prepare_for_meeting', pg_temp.t() + 3, null),
  (pg_temp.o('Salesforce data lake'),             'prepare_for_meeting', pg_temp.t() + 7, 'Prepare the project kick-off presentation.'),
  (pg_temp.o('CVS Health patient app'),            'follow_up',           pg_temp.t() - 4, 'Check how the first release is going.'),
  (pg_temp.o('Comcast subscriber CRM'),          'follow_up',           pg_temp.t() + 60, 'Check back after the next budget round.'),
  (pg_temp.o('ADM irrigation sensors'),      'schedule_meeting',    pg_temp.t() + 6, null);

-- Contacts on opportunities. MetLife has three decision makers. Target loyalty
-- has several roles. Marit is archived and still on the Caterpillar win.
insert into public.opportunity_contacts (opportunity_id, contact_id, role) values
  (pg_temp.o('MetLife claims modernisation'),     pg_temp.ct('Vos'),        'decision_maker'),
  (pg_temp.o('MetLife claims modernisation'),     pg_temp.ct('Dekker'),     'decision_maker'),
  (pg_temp.o('MetLife claims modernisation'),     pg_temp.ct('Dijkstra'),   'decision_maker'),
  (pg_temp.o('MetLife claims modernisation'),     pg_temp.ct('Meijer'),     'budget_holder'),
  (pg_temp.o('Target loyalty app'),         pg_temp.ct('van Dam'),    'decision_maker'),
  (pg_temp.o('Target loyalty app'),         pg_temp.ct('Hendriks'),   'influencer'),
  (pg_temp.o('Target loyalty app'),         pg_temp.ct('Aydin'),      'champion'),
  (pg_temp.o('FedEx Freight fleet tracking'),   pg_temp.ct('Kramer'),     'decision_maker'),
  (pg_temp.o('FedEx Freight fleet tracking'),   pg_temp.ct('Mulder'),     'user'),
  (pg_temp.o('FedEx portal discovery'),  pg_temp.ct('Smit'),       'decision_maker'),
  (pg_temp.o('FedEx portal discovery'),  pg_temp.ct('Bakker'),     'champion'),
  (pg_temp.o('Salesforce data lake'),             pg_temp.ct('Lindqvist'),  'decision_maker'),
  (pg_temp.o('Salesforce data lake'),             pg_temp.ct('Hoekstra'),   'champion'),
  (pg_temp.o('Salesforce data lake'),             pg_temp.ct('Peeters'),    'budget_holder'),
  (pg_temp.o('Salesforce BI embedded analytics'), pg_temp.ct('Hoekstra'),   'champion'),
  (pg_temp.o('CVS Health scheduling system'),      pg_temp.ct('Koster'),     'decision_maker'),
  (pg_temp.o('CVS Health scheduling system'),      pg_temp.ct('Brouwer'),    'user'),
  (pg_temp.o('Caterpillar plant dashboards'),        pg_temp.ct('Veen'),       'decision_maker'),
  (pg_temp.o('Caterpillar plant dashboards'),        pg_temp.ct('Scholten'),   'influencer'),
  (pg_temp.o('ADM farm data pipeline'),      pg_temp.ct('Boer'),       'decision_maker'),
  (pg_temp.o('Comcast content platform'),        pg_temp.ct('Postma'),     'decision_maker'),
  (pg_temp.o('Chevron grid reporting'),         pg_temp.ct('Weber'),      'decision_maker');

-- Lotte changes company. Her link on the FedEx opportunity stays.
update public.contacts set company_id = pg_temp.c('Target') where last_name = 'Bakker';

-- Notes (each also gets a timeline entry further down)
insert into public.notes (company_id, contact_id, opportunity_id, text, author_id, created_at, updated_at) values
  (null, null, pg_temp.o('Target loyalty app'), 'Floor wants a fixed-price option for phase one. Revisit pricing before the next call.', pg_temp.u('MB'), pg_temp.ago(8), pg_temp.ago(8)),
  (null, null, pg_temp.o('MetLife claims modernisation'), 'Three people share the final say here. Align on one summary before the proposal.', pg_temp.u('SV'), pg_temp.ago(6), pg_temp.ago(6)),
  (pg_temp.c('MetLife'), null, null, 'Ingrid is the preferred contact. Bas prefers email over calls.', pg_temp.u('SV'), pg_temp.ago(20), pg_temp.ago(20)),
  (null, pg_temp.ct('Bakker'), null, 'Moved to Target. Still the best route to the FedEx fleet team.', pg_temp.u('DJ'), pg_temp.ago(10), pg_temp.ago(10)),
  (null, null, pg_temp.o('ADM farm data pipeline'), 'The expected close date has passed. Waiting for budget confirmation.', pg_temp.u('DJ'), pg_temp.ago(3), pg_temp.ago(3)),
  (pg_temp.c('FedEx Freight'), null, null, 'Not the same company as FedEx. Check before creating anything new.', pg_temp.u('MB'), pg_temp.ago(30), pg_temp.ago(30));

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
  (null, null, pg_temp.o('Target loyalty app'), 'next_action_completed',
    'Call decision maker completed. Outcome: Floor agreed to a revised scope, pricing review is next.', pg_temp.u('MB'), pg_temp.ago(14)),
  (null, null, pg_temp.o('CVS Health scheduling system'), 'next_action_completed',
    'Schedule meeting completed. Outcome: Walkthrough held with Sanne and Willem.', pg_temp.u('DJ'), pg_temp.ago(21)),
  -- Tracked changes
  (null, null, pg_temp.o('Target loyalty app'), 'deal_value_changed',
    'Deal value changed from €280,000 to €320,000', pg_temp.u('MB'), pg_temp.ago(15)),
  (null, null, pg_temp.o('MetLife broker portal'), 'owner_changed',
    'Owner changed from Daan Jansen to Sophie de Vries', pg_temp.u('SV'), pg_temp.ago(22)),
  (null, null, pg_temp.o('Salesforce data lake'), 'next_action_changed',
    'Next action set: Prepare for meeting, due in 7 days', pg_temp.u('SV'), pg_temp.ago(4)),
  -- Reopened: lost, then back to Qualified
  (null, null, pg_temp.o('ADM irrigation sensors'), 'stage_changed',
    'Stage changed to Lost. Closing reason: Stalled or no decision', pg_temp.u('DJ'), pg_temp.ago(45)),
  (null, null, pg_temp.o('ADM irrigation sensors'), 'reopened',
    'Reopened and moved back to Qualified', pg_temp.u('DJ'), pg_temp.ago(12)),
  -- Customers because of a won opportunity
  (pg_temp.c('Salesforce'), null, null, 'relationship_promoted',
    'Became a Customer after the opportunity "Salesforce data lake" was won', pg_temp.u('SV'), greatest(pg_temp.t() - 5, pg_temp.q())::timestamptz),
  (pg_temp.c('CVS Health'), null, null, 'relationship_promoted',
    'Became a Customer after the opportunity "CVS Health patient app" was won', pg_temp.u('DJ'), (pg_temp.q() - 25)::timestamptz),
  (pg_temp.c('Caterpillar'), null, null, 'relationship_promoted',
    'Became a Customer after the opportunity "Caterpillar plant dashboards" was won', pg_temp.u('SV'), (pg_temp.q() - 60)::timestamptz),
  -- A contact who changed company
  (null, pg_temp.ct('Bakker'), null, 'company_changed',
    'Company changed from FedEx to Target', pg_temp.u('DJ'), pg_temp.ago(10)),
  -- Archived records
  (pg_temp.c('Caterpillar'), null, null, 'archived', 'Company archived', pg_temp.u('SV'), pg_temp.ago(25)),
  (null, pg_temp.ct('Scholten'), null, 'archived', 'Contact archived', pg_temp.u('SV'), pg_temp.ago(40)),
  (null, null, pg_temp.o('Target legacy migration'), 'archived', 'Opportunity archived', pg_temp.u('MB'), pg_temp.ago(35));

-- Projects (spec/11): every won opportunity has its project, and one internal project is an example.
with created as (
  insert into public.projects (name, kind, opportunity_id, company_id, lead_id, start_date, end_date)
  select o.name, 'external', o.id, o.company_id, o.owner_id, o.project_start_date, o.project_end_date
  from public.opportunities o
  where o.stage = 'won' and o.project_start_date is not null and o.project_end_date is not null
  returning id, opportunity_id, name
)
insert into public.timeline_entries (opportunity_id, project_id, entry_type, detail)
select opportunity_id, id, 'project_created', format('Project created: "%s"', name) from created;

with internal as (
  insert into public.projects (name, kind, lead_id, start_date, end_date)
  values ('Internal knowledge base', 'internal', pg_temp.u('SV'), pg_temp.t() + 14, pg_temp.t() + 120)
  returning id, name
)
insert into public.timeline_entries (project_id, entry_type, detail, actor_id)
select id, 'project_created', format('Project created: "%s"', name), pg_temp.u('SV') from internal;

commit;

// End-to-end test of projects (spec/11): a win creates the project, leaving Won asks first and suspends
// it, winning again resumes the same project, internal and manual projects, the status changes, the
// delivery period, and the guards of the database functions.
//
// It needs the dev server running and the Supabase variables in .env.local. It creates its own scratch
// company, opportunity and projects (ZZ), and removes everything at the end.
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-projects.js
//
// BROWSER=webkit runs it in Safari's engine. Each run adds a few error lines to the Supabase logs,
// because it checks the guards of the database on purpose.
const { engine, BASE, rest, deleteProcessesOf, deleteProjects, assert, createReport, run } = require('./lib/e2e-helpers');

const report = createReport('e2e-projects');
const { step } = report;

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date());
const rpc = (name, body) => rest(`/rpc/${name}`, 'POST', body);
const rejects = async (promise, code) => {
  try {
    await promise;
  } catch (e) {
    assert(String(e.message).includes(code), `expected ${code}, got ${e.message}`);
    return;
  }
  throw new Error(`expected ${code}, but it succeeded`);
};

run(async () => {
  let companyId, oppId;
  const browser = await engine.launch({ headless: true });
  try {
    const [company] = await rest('/companies', 'POST', { name: 'ZZ Projects Co', website: 'zz-projects.example', owner_id: 1, relationship: 'prospect' });
    companyId = company.id;
    const [prop] = await rest('/propositions?select=id&active=eq.true&limit=1');
    const [opp] = await rest('/opportunities', 'POST', {
      name: 'ZZ Projects Deal', company_id: companyId, owner_id: 2, stage: 'negotiation', deal_value: 50000, win_percentage: 60,
      expected_close_date: '2027-06-01', project_start_date: '2027-07-01', project_end_date: '2027-12-01',
    });
    oppId = opp.id;
    await rest('/opportunity_propositions', 'POST', { opportunity_id: oppId, proposition_id: prop.id });

    const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
    report.watch(page);
    const errors = [];
    // React's dev-only profiling throws "negative time stamp" in flushComponentPerformance, a framework issue.
    page.on('pageerror', (e) => {
      if (process.env.DEBUG_CONSOLE) console.log('pageerror at step', report.current(), String(e.stack || e).slice(0, 400));
      if (String(e.stack || '').includes('flushComponentPerformance')) return;
      // WebKit in dev mode reports the response of a server action as cancelled when the result removes the
      // component that started it (the controls of a completed project), and the dev overlay then fails to
      // load stack frames. The action has completed: the steps check the data and the page.
      if (/Load failed|__nextjs_original-stack-frames/.test(String(e))) return;
      errors.push(String(e).slice(0, 160));
    });
    if (process.env.DEBUG_CONSOLE) page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log('console', m.type(), m.text().slice(0, 300)); });
    if (process.env.DEBUG_CONSOLE) page.on('requestfailed', (r) => console.log('requestfailed at', report.current(), r.method(), r.url().slice(0, 140), r.failure()?.errorText));
    const dialog = () => page.getByRole('dialog');
    const projectOf = async () => (await rest(`/projects?opportunity_id=eq.${oppId}&select=*`))[0];
    const projectsOf = () => rest(`/projects?opportunity_id=eq.${oppId}&select=id`);
    const entries = (projectId) => rest(`/timeline_entries?project_id=eq.${projectId}&select=entry_type,detail,opportunity_id&order=id.asc`);
    const stageOf = async () => (await rest(`/opportunities?id=eq.${oppId}&select=stage`))[0].stage;
    const until = async (read, ok, msg) => {
      for (let i = 0; i < 60; i++) { const v = await read(); if (ok(v)) return v; await page.waitForTimeout(150); }
      throw new Error(msg);
    };
    const choose = async (name, option) => {
      await page.getByRole('combobox', { name }).click();
      await page.getByRole('option', { name: option, exact: true }).click();
    };

    // ---- win the opportunity
    await page.goto(`${BASE}/opportunities/${oppId}`, { waitUntil: 'networkidle' });
    await choose('Stage', 'Won');
    await dialog().waitFor();
    await dialog().getByRole('combobox', { name: 'Closing reason' }).click();
    await page.getByRole('option', { name: 'Other', exact: true }).click();
    await dialog().getByLabel('Closing note').fill('ZZ test');
    await dialog().getByRole('button', { name: 'Move to Won' }).click();
    await dialog().waitFor({ state: 'detached' });
    await until(projectOf, (p) => p, 'no project created');
    const first = await projectOf();

    await step('a win creates the external project from the opportunity', async () => {
      assert(first.kind === 'external' && first.status === 'active', 'wrong kind or status');
      assert(first.name === 'ZZ Projects Deal' && first.company_id === companyId && first.lead_id === 2, 'name, company or lead not taken from the opportunity');
      assert(first.start_date === '2027-07-01' && first.end_date === '2027-12-01', 'dates not copied');
      const e = await entries(first.id);
      assert(e.length === 1 && e[0].entry_type === 'project_created' && e[0].opportunity_id === oppId, 'the entry should be on the project and on the opportunity');
    });

    await step('the opportunity page has a Project card, and the Projects list shows the project', async () => {
      await page.goto(`${BASE}/opportunities/${oppId}`, { waitUntil: 'networkidle' });
      await page.getByRole('link', { name: 'ZZ Projects Deal' }).first().waitFor();
      await page.getByText('No role needs yet').waitFor();
      await page.getByText('Project created: "ZZ Projects Deal"').first().waitFor();
      await page.goto(`${BASE}/projects`, { waitUntil: 'networkidle' });
      const row = page.getByRole('row').filter({ hasText: 'ZZ Projects Deal' });
      await row.waitFor();
      const txt = await row.innerText();
      assert(txt.includes('External') && txt.includes('Active') && txt.includes('No role needs'), `row: ${txt}`);
      assert(!txt.includes('No opportunity'), 'a project with an opportunity should not say so');
    });

    await step('the project page shows its data, and an external project with an opportunity cannot be cancelled', async () => {
      await page.goto(`${BASE}/projects/${first.id}`, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'ZZ Projects Deal' }).waitFor();
      await page.getByRole('button', { name: 'Complete project' }).waitFor();
      assert((await page.getByRole('button', { name: 'Cancel project' }).count()) === 0, 'Cancel project should not be offered');
      await page.getByText('1 Jul 2027').waitFor();
      await page.getByRole('button', { name: 'Edit Name' }).waitFor();
    });

    await step('moving out of Won asks first, and Cancel changes nothing', async () => {
      await page.goto(`${BASE}/opportunities/${oppId}`, { waitUntil: 'networkidle' });
      await choose('Stage', 'Qualified');
      await dialog().waitFor();
      const txt = await dialog().innerText();
      assert(txt.includes('suspend the project') && txt.includes('cancel the running project start process'), `dialog text: ${txt}`);
      await dialog().getByRole('button', { name: 'Cancel' }).click();
      await dialog().waitFor({ state: 'detached' });
      assert((await stageOf()) === 'won' && (await projectOf()).status === 'active', 'cancelling still moved the opportunity');
    });

    await step('confirming suspends the project with the reason and cancels the process', async () => {
      await choose('Stage', 'Qualified');
      await dialog().getByRole('button', { name: 'Move', exact: true }).click();
      await dialog().waitFor({ state: 'detached' });
      const p = await until(projectOf, (x) => x.status === 'suspended', 'project not suspended');
      assert(p.status_reason === 'Opportunity no longer won' && p.ended_at === null, 'reason or ended_at wrong');
      const procs = await rest(`/processes?opportunity_id=eq.${oppId}&select=status`);
      assert(procs.length === 1 && procs[0].status === 'cancelled', 'process not cancelled');
      assert((await entries(first.id)).some((e) => e.entry_type === 'project_suspended' && e.detail.includes('Opportunity no longer won')), 'no suspended entry');
    });

    await step('a suspended project is read-only, and Resume is refused while the opportunity is not Won', async () => {
      await page.goto(`${BASE}/projects/${first.id}`, { waitUntil: 'networkidle' });
      await page.getByRole('status').filter({ hasText: 'Suspended. Reason: Opportunity no longer won' }).waitFor();
      assert((await page.getByRole('button', { name: 'Edit Start date' }).count()) === 0, 'the dates should have no pencil while suspended');
      await page.getByRole('button', { name: 'Edit Lead' }).waitFor(); // the lead can still change
      await page.getByText('The delivery period can only be changed while the project is active.').waitFor();
      await page.getByRole('button', { name: 'Resume' }).click();
      await page.getByText('The opportunity is not Won, so this project cannot resume.').waitFor();
      assert((await projectOf()).status === 'suspended', 'resumed although the opportunity is not Won');
      await page.goto(`${BASE}/projects?tab=suspended`, { waitUntil: 'networkidle' });
      await page.getByRole('row').filter({ hasText: 'ZZ Projects Deal' }).waitFor();
    });

    await step('winning again makes the same project active again, and starts a new process', async () => {
      await page.goto(`${BASE}/opportunities/${oppId}`, { waitUntil: 'networkidle' });
      await choose('Stage', 'Won');
      await dialog().waitFor();
      await dialog().getByRole('combobox', { name: 'Closing reason' }).click();
      await page.getByRole('option', { name: 'Other', exact: true }).click();
      await dialog().getByLabel('Closing note').fill('ZZ again');
      await dialog().getByRole('button', { name: 'Move to Won' }).click();
      await dialog().waitFor({ state: 'detached' });
      const p = await until(projectOf, (x) => x.status === 'active', 'project not active again');
      assert(p.id === first.id && p.status_reason === null, 'should be the same project, without a reason');
      assert((await projectsOf()).length === 1, 'a second project was created');
      assert((await entries(first.id)).some((e) => e.entry_type === 'project_resumed'), 'no resumed entry');
      const procs = await rest(`/processes?opportunity_id=eq.${oppId}&select=status&order=id`);
      assert(procs.length === 2 && procs[1].status === 'running', 'a new process should be running');
    });

    await step('the delivery period of an active project can be changed, and is logged', async () => {
      await page.goto(`${BASE}/projects/${first.id}`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Edit End date' }).click();
      await page.getByLabel('End date', { exact: true }).fill('2028-01-31');
      await page.keyboard.press('Enter');
      await until(projectOf, (x) => x.end_date === '2028-01-31', 'dates not saved');
      assert((await entries(first.id)).some((e) => e.entry_type === 'project_dates_changed' && e.detail.includes('31 Jan 2028')), 'no dates entry');
      await page.getByRole('button', { name: 'Edit End date' }).click();
      await page.getByLabel('End date', { exact: true }).fill('2027-01-01');
      await page.keyboard.press('Enter');
      await page.getByText('The end date cannot be before the start date.').waitFor();
      assert((await projectOf()).end_date === '2028-01-31', 'an invalid period was saved');
    });

    await step('suspending by hand needs a reason, and Resume brings it back', async () => {
      await page.goto(`${BASE}/projects/${first.id}`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Suspend', exact: true }).click();
      await dialog().getByRole('button', { name: 'Suspend project' }).click();
      await dialog().getByRole('alert').waitFor();
      assert((await projectOf()).status === 'active', 'suspended without a reason');
      await dialog().getByLabel('Reason').fill('Customer postponed the start');
      await dialog().getByRole('button', { name: 'Suspend project' }).click();
      await dialog().waitFor({ state: 'detached' });
      const p = await until(projectOf, (x) => x.status === 'suspended', 'not suspended');
      assert(p.status_reason === 'Customer postponed the start', 'reason not kept');
      await page.getByRole('button', { name: 'Resume' }).click();
      await until(projectOf, (x) => x.status === 'active', 'not resumed');
    });

    await step('completing asks first, ends the project and makes it read-only', async () => {
      await page.goto(`${BASE}/projects/${first.id}`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Complete project' }).click();
      await dialog().getByRole('button', { name: 'Complete project' }).click();
      await dialog().waitFor({ state: 'detached' });
      const p = await until(projectOf, (x) => x.status === 'completed', 'not completed');
      assert(p.ended_at, 'ended_at not set');
      await page.getByText('This project is completed and read-only.').waitFor();
      assert((await page.getByRole('button', { name: 'Complete project' }).count()) === 0, 'a completed project still offers Complete');
      await page.waitForLoadState('networkidle'); // the page's own refresh must finish before the next page opens
      await page.goto(`${BASE}/projects?tab=completed`, { waitUntil: 'networkidle' });
      await page.getByRole('row').filter({ hasText: 'ZZ Projects Deal' }).waitFor();
    });

    let internalId;
    await step('an internal project can be created, with validation', async () => {
      await page.goto(`${BASE}/projects`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'New project' }).click();
      await dialog().getByRole('button', { name: 'Create project' }).click();
      await dialog().getByRole('alert').first().waitFor();
      await dialog().getByLabel('Name').fill('ZZ Internal tool');
      await dialog().getByLabel('Start date').fill('2027-03-01');
      await dialog().getByLabel('End date').fill('2027-02-01');
      await dialog().getByRole('button', { name: 'Create project' }).click();
      await dialog().getByText('The end date cannot be before the start date.').waitFor();
      await dialog().getByLabel('End date').fill('2027-04-30');
      await dialog().getByRole('button', { name: 'Create project' }).click();
      await page.waitForURL(/\/projects\/\d+/);
      const [p] = await rest('/projects?name=eq.ZZ%20Internal%20tool&select=*');
      internalId = p.id;
      assert(p.kind === 'internal' && p.company_id === null && p.opportunity_id === null && p.status === 'active', 'wrong internal project');
      const e = await entries(p.id);
      assert(e.length === 1 && e[0].opportunity_id === null, 'the entry belongs to the project alone');
      await page.getByRole('button', { name: 'Cancel project' }).waitFor();
    });

    await step('an internal project can be renamed, re-led and cancelled with a reason', async () => {
      await page.goto(`${BASE}/projects/${internalId}`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Edit Name' }).click();
      await page.getByLabel('Name', { exact: true }).fill('ZZ Internal tool v2');
      await page.keyboard.press('Enter');
      await until(async () => (await rest(`/projects?id=eq.${internalId}&select=name`))[0], (x) => x.name === 'ZZ Internal tool v2', 'rename not saved');
      const lead = (await rest('/app_users?select=name&id=eq.3'))[0].name;
      await page.getByRole('button', { name: 'Edit Lead' }).click();
      await page.getByRole('option', { name: lead, exact: true }).click();
      await until(async () => (await rest(`/projects?id=eq.${internalId}&select=lead_id`))[0], (x) => x.lead_id === 3, 'lead not saved');
      await page.getByRole('button', { name: 'Cancel project' }).click();
      await dialog().getByRole('button', { name: 'Cancel project' }).click();
      await dialog().getByRole('alert').waitFor();
      await dialog().getByLabel('Reason').fill('No budget');
      await dialog().getByRole('button', { name: 'Cancel project' }).click();
      await dialog().waitFor({ state: 'detached' });
      const p = await until(async () => (await rest(`/projects?id=eq.${internalId}&select=*`))[0], (x) => x.status === 'cancelled', 'not cancelled');
      assert(p.status_reason === 'No budget' && p.ended_at, 'reason or ended_at wrong');
      await page.getByRole('status').filter({ hasText: 'Cancelled. Reason: No budget' }).waitFor();
    });

    let manualId;
    await step('an external project can be created by hand for a company, without an opportunity', async () => {
      await page.goto(`${BASE}/projects`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'New project' }).click();
      await dialog().getByRole('combobox', { name: 'Kind' }).click();
      await page.getByRole('option', { name: 'External', exact: true }).click();
      await dialog().getByLabel('Name').fill('ZZ Running project');
      await dialog().getByLabel('Start date').fill('2026-01-01');
      await dialog().getByLabel('End date').fill('2026-06-30');
      await dialog().getByRole('button', { name: 'Create project' }).click();
      await dialog().getByText('This field is required.').first().waitFor();
      await dialog().getByRole('combobox', { name: 'Company' }).click();
      await page.getByRole('option', { name: 'ZZ Projects Co', exact: true }).click();
      await dialog().getByRole('button', { name: 'Create project' }).click();
      await page.waitForURL(/\/projects\/\d+/);
      const [p] = await rest('/projects?name=eq.ZZ%20Running%20project&select=*');
      manualId = p.id;
      assert(p.kind === 'external' && p.company_id === companyId && p.opportunity_id === null, 'wrong manual project');
      await page.goto(`${BASE}/projects`, { waitUntil: 'networkidle' });
      const row = page.getByRole('row').filter({ hasText: 'ZZ Running project' });
      await row.waitFor();
      const txt = await row.innerText();
      assert(txt.includes('No opportunity'), 'should say that it has no opportunity');
      assert(txt.includes('Past end date'), 'an active project whose end date has passed should say so');
    });

    await step('the list filters by kind and lead, and keeps them in the URL', async () => {
      await page.goto(`${BASE}/projects?kind=internal`, { waitUntil: 'networkidle' });
      assert((await page.getByRole('row').filter({ hasText: 'ZZ Running project' }).count()) === 0, 'kind filter did not exclude external');
      await page.goto(`${BASE}/projects?tab=cancelled&kind=internal`, { waitUntil: 'networkidle' });
      await page.getByRole('row').filter({ hasText: 'ZZ Internal tool v2' }).waitFor();
      await page.goto(`${BASE}/projects?lead=1`, { waitUntil: 'networkidle' });
      assert((await page.getByRole('row').filter({ hasText: 'ZZ Running project' }).count()) === 1, 'lead filter should keep a project led by that user');
    });

    await step('the database guards refuse a wrong status, a second project, an internal project with a company and a bad period', async () => {
      await rejects(rpc('change_project_status', { p_project_id: manualId, p_from: 'suspended', p_to: 'active', p_reason: null, p_actor: 1 }), 'project_wrong_status');
      await rejects(rest('/projects', 'POST', { name: 'ZZ dup', kind: 'external', opportunity_id: oppId, company_id: companyId, lead_id: 1, start_date: '2027-01-01', end_date: '2027-02-01' }), 'projects_opportunity_id_key');
      await rejects(rest('/projects', 'POST', { name: 'ZZ bad', kind: 'internal', company_id: companyId, lead_id: 1, start_date: '2027-01-01', end_date: '2027-02-01' }), '23514');
      await rejects(rest('/projects', 'POST', { name: 'ZZ bad2', kind: 'internal', lead_id: 1, start_date: '2027-03-01', end_date: '2027-02-01' }), '23514');
      await rejects(rpc('update_project_dates', { p_project_id: first.id, p_start: '2027-01-01', p_end: '2027-02-01', p_actor: 1 }), 'project_wrong_status');
    });

    await step('moving a Won card out of Won on the board asks first', async () => {
      // A new project start process for a fresh win, so there is something to lose.
      await rest(`/projects?id=eq.${first.id}`, 'PATCH', { status: 'active', ended_at: null });
      await page.goto(`${BASE}/opportunities?view=board&owner=all`, { waitUntil: 'networkidle' });
      const card = page.getByRole('listitem').filter({ hasText: 'ZZ Projects Deal' });
      await card.waitFor();
      await card.getByRole('combobox').click();
      await page.getByRole('option', { name: 'Qualified', exact: true }).click();
      await dialog().waitFor();
      assert((await dialog().innerText()).includes('suspend the project'), 'the board should ask first');
      await dialog().getByRole('button', { name: 'Cancel' }).click();
      await dialog().waitFor({ state: 'detached' });
      assert((await stageOf()) === 'won', 'cancelling moved the card');
    });

    await step('no page errors', async () => {
      assert(errors.length === 0, errors.join(' | '));
    });
  } catch (e) {
    report.fail('setup or crash', e.message);
  } finally {
    await browser.close();
    try {
      await deleteProjects('name=like.ZZ*');
      if (oppId) {
        await deleteProcessesOf(oppId);
        await rest(`/timeline_entries?opportunity_id=eq.${oppId}`, 'DELETE');
        await rest(`/opportunity_propositions?opportunity_id=eq.${oppId}`, 'DELETE');
        await rest(`/opportunities?id=eq.${oppId}`, 'DELETE');
      }
      if (companyId) {
        await rest(`/timeline_entries?company_id=eq.${companyId}`, 'DELETE');
        await rest(`/companies?id=eq.${companyId}`, 'DELETE');
      }
      const left = (await rest('/companies?name=eq.ZZ%20Projects%20Co&select=id')).length + (await rest('/projects?name=like.ZZ*&select=id')).length;
      report.info('cleanup done, scratch records left: ' + left);
    } catch (e) {
      report.fail('cleanup', e.message);
    }
    report.finish();
  }
});

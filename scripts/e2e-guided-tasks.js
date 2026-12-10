// End-to-end test of guided tasks (spec/12): the forms of Register for invoicing, Prepare the contract and
// Hand over, the screens of the dates, roles and employee tasks, the win message with the pasted text, Done being blocked until the required fields are
// filled in, skipping saving nothing, My tasks opening the same forms, and the guard of the database.
//
// It needs the dev server running and the Supabase variables in .env.local. It creates its own scratch
// company, opportunity and process (ZZ), and removes everything at the end.
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-guided-tasks.js
//
// BROWSER=webkit runs it in Safari's engine, BASE_URL points it at another dev server. Each run adds a
// few error lines to the Supabase logs, because it checks a guard of the database on purpose.
const { engine, BASE, rest, deleteProcessesOf, assert, createReport, run, gotoSettled } = require('./lib/e2e-helpers');

const report = createReport('e2e-guided-tasks');
const { step } = report;
const rpc = (name, body) => rest(`/rpc/${name}`, 'POST', body);

run(async () => {
  let companyId, oppId, skillId, annaId;
  const browser = await engine.launch({ headless: true });
  try {
    const users = await rest('/app_users?select=id,name&order=id.asc');
    const owner = users.find((u) => u.id === 2);
    const newLead = users.find((u) => u.id === 1);
    const [company] = await rest('/companies', 'POST', { name: 'ZZ Guided Co', website: 'zz-guided.example', owner_id: 1, relationship: 'prospect' });
    companyId = company.id;
    const [skill] = await rest('/items', 'POST', { name: 'ZZ Guided Skill', kind: 'skill' });
    skillId = skill.id;
    const [anna] = await rest('/employees', 'POST', { name: 'ZZ Guided Anna' });
    annaId = anna.id;
    await rest('/employee_levels', 'POST', { employee_id: annaId, item_id: skillId, level: 3 });
    const [prop] = await rest('/propositions?select=id&active=eq.true&limit=1');
    const [opp] = await rest('/opportunities', 'POST', {
      name: 'ZZ Guided Deal', company_id: companyId, owner_id: owner.id, stage: 'negotiation', deal_value: 50000, win_percentage: 60,
      expected_close_date: '2027-06-01', project_start_date: '2027-07-01', project_end_date: '2027-12-01',
    });
    oppId = opp.id;
    await rest('/opportunity_propositions', 'POST', { opportunity_id: oppId, proposition_id: prop.id });

    const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
    report.watch(page);
    const errors = [];
    page.on('pageerror', (e) => {
      if (String(e.stack || '').includes('flushComponentPerformance')) return;
      if (/Load failed|__nextjs_original-stack-frames/.test(String(e))) return;
      errors.push(String(e).slice(0, 160));
    });
    const dialog = () => page.getByRole('dialog');
    const until = async (read, ok, msg) => {
      for (let i = 0; i < 60; i++) { const v = await read(); if (ok(v)) return v; await page.waitForTimeout(150); }
      throw new Error(msg);
    };

    // ---- win the opportunity, which starts the process
    await page.goto(`${BASE}/opportunities/${oppId}`, { waitUntil: 'networkidle' });
    await page.getByRole('combobox', { name: 'Stage' }).click();
    await page.getByRole('option', { name: 'Won', exact: true }).click();
    await dialog().waitFor();
    await dialog().getByRole('combobox', { name: 'Closing reason' }).click();
    await page.getByRole('option', { name: 'Other', exact: true }).click();
    await dialog().getByLabel('Closing note').fill('ZZ test');
    await dialog().getByRole('button', { name: 'Move to Won' }).click();
    await dialog().waitFor({ state: 'detached' });
    const [proc] = await until(() => rest(`/processes?opportunity_id=eq.${oppId}&select=id`), (x) => x.length === 1, 'no process');
    const [project] = await rest(`/projects?opportunity_id=eq.${oppId}&select=id,lead_id`);
    const taskOf = async (title) => (await rest(`/process_tasks?process_id=eq.${proc.id}&title=eq.${encodeURIComponent(title)}&select=*`))[0];
    const companyNow = async () => (await rest(`/companies?id=eq.${companyId}&select=invoice_email,customer_reference,payment_term_days`))[0];
    const open = () => gotoSettled(page, `${BASE}/processes/${proc.id}`);
    // The selected step is the focus area of the process page; a step is chosen in the column (spec/12 rule 12).
    const focus = () => page.locator('section[aria-labelledby="focus-title"]');
    const column = () => page.getByRole('navigation', { name: 'Steps of the process' });
    const openStep = async (title) => {
      await open();
      await column().getByRole('link', { name: title }).click();
      await focus().getByRole('heading', { name: title }).waitFor();
    };

    await step('the page opens on the next open task, a step is chosen by the address, and Collected so far lists every step', async () => {
      await open();
      await focus().getByRole('heading', { name: 'Announce the win internally' }).waitFor();
      const roles = await taskOf('Define the roles needed');
      await page.goto(`${BASE}/processes/${proc.id}?task=${roles.id}`, { waitUntil: 'networkidle' });
      await focus().getByRole('heading', { name: 'Define the roles needed' }).waitFor();
      assert((await column().getByRole('link', { name: 'Define the roles needed' }).getAttribute('aria-current')) === 'step', 'the selected step should be marked in the column');
      await page.goto(`${BASE}/processes/${proc.id}?task=not-a-task`, { waitUntil: 'networkidle' });
      await focus().getByRole('heading', { name: 'Announce the win internally' }).waitFor();
      await column().getByRole('link', { name: 'Collected so far' }).click();
      await page.getByRole('heading', { name: 'Collected so far', level: 2 }).waitFor();
      assert(page.url().endsWith('?task=collected'), page.url());
      await page.getByText('Not filled in yet').first().waitFor();
      await page.getByText('Current step').first().waitFor();
      await page.screenshot({ path: 'screenshots/process-collected.png', fullPage: true });
    });

    await step('Register for invoicing opens a form, and Done waits for the invoice email', async () => {
      await openStep('Register the customer for invoicing');
      await focus().getByText('Still needed: Invoice email').waitFor();
      assert(await focus().getByRole('button', { name: 'Done', exact: true }).isDisabled(), 'Done should be disabled');
      await page.waitForTimeout(400); // the dialog fades in
      await page.screenshot({ path: 'screenshots/guided-form.png' });
      await focus().getByLabel('Invoice email').fill('not-an-email');
      assert(!(await focus().getByRole('button', { name: 'Done', exact: true }).isDisabled()), 'Done should be enabled once the field is filled');
      await focus().getByRole('button', { name: 'Done', exact: true }).click();
      await focus().getByText('This value is not valid.').waitFor();
      assert((await taskOf('Register the customer for invoicing')).status === 'open', 'the task closed with a wrong email');
    });

    await step('a valid form completes the task and saves the answers on the company', async () => {
      await focus().getByLabel('Invoice email').fill('ap@zz-guided.example');
      await focus().getByLabel('Payment term (days)').fill('30');
      await focus().getByRole('button', { name: 'Done', exact: true }).click();
      const t = await until(() => taskOf('Register the customer for invoicing'), (x) => x.status === 'done', 'task not done');
      assert(t.answers === null && t.closing_note === null, `nothing is kept on the task: ${JSON.stringify(t.answers)}`);
      const c = await companyNow();
      assert(c.invoice_email === 'ap@zz-guided.example' && c.payment_term_days === 30 && c.customer_reference === null, JSON.stringify(c));
    });

    await step('the contract form keeps its answers on the task', async () => {
      await openStep('Prepare the contract and project set-up');
      await focus().getByLabel('Contract signed date').fill('2027-01-03');
      await focus().getByLabel('Note').fill('Signed by both parties');
      await focus().getByRole('button', { name: 'Done', exact: true }).click();
      const t = await until(() => taskOf('Prepare the contract and project set-up'), (x) => x.status === 'done', 'task not done');
      assert(t.answers.contract_signed_date === '2027-01-03' && t.answers.note === 'Signed by both parties' && !('contract_reference' in t.answers), JSON.stringify(t.answers));
    });

    await step('the handover changes the lead of the project and logs it', async () => {
      await openStep('Hand over to the delivery lead');
      await focus().getByText('Still needed: Delivery lead, Handover note').waitFor();
      await focus().getByRole('combobox', { name: 'Delivery lead', exact: true }).click();
      await page.getByRole('option', { name: newLead.name, exact: true }).click();
      await focus().getByLabel('Handover note').fill('All yours');
      await focus().getByRole('button', { name: 'Done', exact: true }).click();
      const t = await until(() => taskOf('Hand over to the delivery lead'), (x) => x.status === 'done', 'task not done');
      assert(JSON.stringify(t.answers) === '{"handover_note":"All yours"}', JSON.stringify(t.answers));
      const [p] = await rest(`/projects?id=eq.${project.id}&select=lead_id`);
      assert(p.lead_id === newLead.id, 'lead not changed');
      const e = await rest(`/timeline_entries?project_id=eq.${project.id}&entry_type=eq.project_lead_changed&select=detail,opportunity_id`);
      assert(e.length === 1 && e[0].detail === `Project lead changed to ${newLead.name}` && e[0].opportunity_id === oppId, JSON.stringify(e));
    });

    await step('the delivery dates screen confirms the dates, saves a change and logs both', async () => {
      await rest(`/processes?id=eq.${proc.id}`, 'PATCH', { stage: 'scheduling' });
      await openStep('Confirm the agreed delivery dates');
      await focus().getByLabel('Start date').waitFor();
      assert((await focus().getByLabel('Start date').inputValue()) === '2027-07-01' && (await focus().getByLabel('End date').inputValue()) === '2027-12-01', 'the dates of the project should be filled in');
      await focus().getByLabel('End date').fill('2027-06-01');
      await focus().getByText('The end date cannot be before the start date.').waitFor();
      assert(await focus().getByRole('button', { name: 'Done', exact: true }).isDisabled(), 'Done should wait for a valid period');
      await page.waitForTimeout(500);
      await page.screenshot({ path: 'screenshots/guided-dates.png' });
      await focus().getByLabel('Start date').fill('2027-08-01');
      await focus().getByLabel('End date').fill('2028-01-31');
      await focus().getByRole('button', { name: 'Done', exact: true }).click();
      await until(() => taskOf('Confirm the agreed delivery dates'), (x) => x.status === 'done', 'task not done');
      const [p] = await rest(`/projects?id=eq.${project.id}&select=start_date,end_date`);
      assert(p.start_date === '2027-08-01' && p.end_date === '2028-01-31', JSON.stringify(p));
      const e = await rest(`/timeline_entries?opportunity_id=eq.${oppId}&entry_type=in.(delivery_dates_set,project_dates_changed)&select=entry_type,detail`);
      assert(e.some((x) => x.entry_type === 'delivery_dates_set' && x.detail === 'Delivery dates set: 1 Aug 2027 to 31 Jan 2028'), JSON.stringify(e));
      assert(e.some((x) => x.entry_type === 'project_dates_changed' && x.detail.includes('1 Jul 2027 to 1 Dec 2027') && x.detail.includes('1 Aug 2027 to 31 Jan 2028')), JSON.stringify(e));
    });

    await step('the roles screen adds a role inside the task, and Done waits for it', async () => {
      await openStep('Define the roles needed');
      await focus().getByText('Add at least one role to the project first.').waitFor();
      assert(await focus().getByRole('button', { name: 'Done', exact: true }).isDisabled(), 'Done should wait for a role');
      await focus().getByRole('button', { name: 'Add role' }).click();
      const inner = () => page.getByRole('dialog').last();
      await inner().getByRole('checkbox', { name: 'ZZ Guided Skill' }).click();
      await inner().getByRole('button', { name: 'Save' }).click();
      await page.getByRole('dialog').filter({ hasText: 'Add a role' }).waitFor({ state: 'detached' });
      await focus().getByText('ZZ Guided Skill').first().waitFor();
      await focus().getByText('Add at least one role to the project first.').waitFor({ state: 'detached' });
      assert(!(await focus().getByRole('button', { name: 'Done', exact: true }).isDisabled()), 'Done should be enabled once there is a role');
      await page.waitForTimeout(500);
      await page.screenshot({ path: 'screenshots/guided-roles.png' });
      await focus().getByRole('button', { name: 'Done', exact: true }).click();
      await until(() => taskOf('Define the roles needed'), (x) => x.status === 'done', 'task not done');
      assert((await rest(`/role_needs?project_id=eq.${project.id}&select=id`)).length === 1, 'the role should be on the project');
    });

    await step('the picker screen fills the role, and Done waits for it', async () => {
      await openStep('Pick employees for the roles');
      await focus().getByText('Pick an employee for every role first.').waitFor();
      assert(await focus().getByRole('button', { name: 'Done', exact: true }).isDisabled(), 'Done should wait for an employee');
      await focus().getByRole('button', { name: /^Pick: / }).click();
      await page.getByRole('dialog').last().getByRole('button', { name: 'Pick ZZ Guided Anna' }).click();
      await page.getByRole('dialog').filter({ hasText: 'Pick an employee for ZZ Guided Skill' }).waitFor({ state: 'detached' });
      await focus().getByText('Pick an employee for every role first.').waitFor({ state: 'detached' });
      await focus().getByRole('button', { name: 'Done', exact: true }).click();
      await until(() => taskOf('Pick employees for the roles'), (x) => x.status === 'done', 'task not done');
      assert((await rest(`/role_needs?project_id=eq.${project.id}&select=employee_id`))[0].employee_id === annaId, 'the employee should be on the role');
    });

    await step('the win message needs the text that was sent, and keeps it as the note', async () => {
      await openStep('Announce the win internally');
      await focus().getByText('Paste the text of the email you sent to mark this task done.').waitFor();
      assert(await focus().getByRole('button', { name: 'Mark done', exact: true }).isDisabled(), 'Mark done should be disabled');
      await page.waitForTimeout(400); // the dialog fades in
      await page.screenshot({ path: 'screenshots/guided-win-message.png' });
      await focus().getByPlaceholder('Paste the text of the email you sent…').fill('Hi all,\nwe won ZZ Guided Deal.');
      await focus().getByRole('button', { name: 'Mark done', exact: true }).click();
      const t = await until(() => taskOf('Announce the win internally'), (x) => x.status === 'done', 'task not done');
      assert(t.closing_note === 'Hi all,\nwe won ZZ Guided Deal.', JSON.stringify(t.closing_note));
    });

    await step('skipping a form task asks for a reason and saves nothing from its form', async () => {
      await openStep('Hold the kickoff meeting with the customer');
      await focus().getByRole('button', { name: 'Skip: Hold the kickoff meeting with the customer' }).click();
      await dialog().getByLabel(/Reason/).fill('Customer postponed');
      await dialog().getByRole('button', { name: 'Skip task' }).click();
      await dialog().waitFor({ state: 'detached' });
      const t = await until(() => taskOf('Hold the kickoff meeting with the customer'), (x) => x.status === 'skipped', 'task not skipped');
      assert(t.answers === null, 'a skipped task has answers');
    });

    await step('the stages and the process complete by themselves when the last mandatory tasks are closed (spec/08 rule 5)', async () => {
      // Pick employees was the last open mandatory task of Scheduling, and skipping the meeting the last of Start.
      const p = await until(() => rest(`/processes?id=eq.${proc.id}&select=status,stage`).then((r) => r[0]), (x) => x.status === 'completed', 'the process did not complete by itself');
      assert(p.stage === 'start', JSON.stringify(p));
      const done = await rest(`/timeline_entries?process_id=eq.${proc.id}&entry_type=in.(process_stage_completed,process_completed)&select=entry_type,detail,actor_id&order=id.asc`);
      assert(
        JSON.stringify(done.map((e) => e.detail)) === JSON.stringify(['Stage completed: Scheduling', 'Stage completed: Start', 'Project start completed']) && done.every((e) => e.actor_id !== null),
        JSON.stringify(done),
      );
      await open();
      await page.getByText('This process is completed and read-only.').waitFor();
      assert((await page.getByRole('button', { name: 'Complete stage' }).count()) === 0, 'a completed process offers no Complete stage');
    });

    await step('My tasks links to the step instead of a Done button, and the form is there', async () => {
      await rest(`/process_tasks?id=eq.${(await taskOf('Communicate the win to the customer')).id}`, 'PATCH', { status: 'skipped', closed_at: new Date().toISOString(), closed_by: owner.id });
      // The kickoff meeting was skipped; add another open task with a form by reopening it for this check.
      await rest(`/process_tasks?id=eq.${(await taskOf('Hold the kickoff meeting with the customer')).id}`, 'PATCH', { status: 'open', closed_at: null, closed_by: null, closing_note: null });
      // The process completed by itself in the step before, so it is set running again for this check.
      await rest(`/processes?id=eq.${proc.id}`, 'PATCH', { status: 'running', ended_at: null });
      await page.goto(`${BASE}/tasks?user=${owner.id}`, { waitUntil: 'networkidle' });
      assert((await page.getByRole('button', { name: 'Done: Hold the kickoff meeting with the customer' }).count()) === 0, 'a task with a form must not have a Done button in My tasks');
      await page.getByRole('link', { name: 'Open task: Hold the kickoff meeting with the customer' }).click();
      await page.waitForURL(/\/processes\/\d+\?task=\d+/);
      await focus().getByRole('heading', { name: 'Hold the kickoff meeting with the customer' }).waitFor();
      await focus().getByLabel('Meeting date').fill('2027-01-10');
      await focus().getByLabel('Attendees').fill('Anna, Ben');
      await focus().getByRole('button', { name: 'Done', exact: true }).click();
      const t = await until(() => taskOf('Hold the kickoff meeting with the customer'), (x) => x.status === 'done', 'task not done');
      assert(t.answers.meeting_date === '2027-01-10' && t.answers.attendees === 'Anna, Ben', JSON.stringify(t.answers));
    });

    await step('the database refuses to complete a task twice, and a lead or dates without an active project', async () => {
      // The process completed by itself when the meeting was done, and a completed process refuses everything first.
      // The stage completes a moment after the task is stored, so wait for it before setting the process running again.
      await until(() => rest(`/processes?id=eq.${proc.id}&select=status`).then((r) => r[0]), (x) => x.status === 'completed', 'the process did not complete again');
      await rest(`/processes?id=eq.${proc.id}`, 'PATCH', { status: 'running', ended_at: null });
      const done = await taskOf('Prepare the contract and project set-up');
      await rpc('complete_guided_task', { p_task_id: done.id, p_note: null, p_answers: null, p_company: {}, p_lead: null, p_actor: 1, p_entries: [], p_project_entries: [] }).then(
        () => { throw new Error('a closed task was completed again'); },
        (e) => assert(String(e.message).includes('task_not_open'), e.message),
      );
      // The guard comes before the check of the task, so any task shows that a lead needs an active project.
      await rest(`/projects?id=eq.${project.id}`, 'PATCH', { status: 'suspended', status_reason: 'ZZ test' });
      await rpc('complete_guided_task', { p_task_id: done.id, p_note: null, p_answers: null, p_company: {}, p_lead: owner.id, p_actor: 1, p_entries: [], p_project_entries: [] }).then(
        () => { throw new Error('a lead was set on a project that is not active'); },
        (e) => assert(String(e.message).includes('needs_project'), e.message),
      );
      await rpc('complete_guided_task', { p_task_id: done.id, p_note: null, p_answers: null, p_company: null, p_lead: null, p_actor: 1, p_entries: [], p_project_entries: [], p_dates: { start: '2027-01-01', end: '2027-02-01' } }).then(
        () => { throw new Error('dates were set on a project that is not active'); },
        (e) => assert(String(e.message).includes('needs_project'), e.message),
      );
    });

    await step('no page errors', async () => {
      assert(errors.length === 0, errors.join(' | '));
    });
  } catch (e) {
    report.fail('setup or crash', e.message);
  } finally {
    await browser.close();
    try {
      for (const p of await rest('/projects?name=like.ZZ*&select=id')) {
        for (const n of await rest(`/role_needs?project_id=eq.${p.id}&select=id`)) await rest(`/role_need_items?role_need_id=eq.${n.id}`, 'DELETE');
        await rest(`/role_needs?project_id=eq.${p.id}`, 'DELETE');
      }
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
      if (annaId) {
        await rest(`/employee_levels?employee_id=eq.${annaId}`, 'DELETE');
        await rest(`/employees?id=eq.${annaId}`, 'DELETE');
      }
      if (skillId) await rest(`/items?id=eq.${skillId}`, 'DELETE');
      const left = (await rest('/companies?name=like.ZZ*&select=id')).length + (await rest('/projects?name=like.ZZ*&select=id')).length;
      report.info('cleanup done, scratch records left: ' + left);
    } catch (e) {
      report.fail('cleanup', e.message);
    }
    report.finish();
  }
});

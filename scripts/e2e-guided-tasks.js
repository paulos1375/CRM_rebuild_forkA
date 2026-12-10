// End-to-end test of guided tasks (spec/12): the forms of Register for invoicing, Prepare the contract and
// Hand over, the win message with the pasted text, Done being blocked until the required fields are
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
const { engine, BASE, rest, deleteProcessesOf, assert, createReport, run } = require('./lib/e2e-helpers');

const report = createReport('e2e-guided-tasks');
const { step } = report;
const rpc = (name, body) => rest(`/rpc/${name}`, 'POST', body);

run(async () => {
  let companyId, oppId;
  const browser = await engine.launch({ headless: true });
  try {
    const users = await rest('/app_users?select=id,name&order=id.asc');
    const owner = users.find((u) => u.id === 2);
    const newLead = users.find((u) => u.id === 1);
    const [company] = await rest('/companies', 'POST', { name: 'ZZ Guided Co', website: 'zz-guided.example', owner_id: 1, relationship: 'prospect' });
    companyId = company.id;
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
    const open = () => page.goto(`${BASE}/processes/${proc.id}`, { waitUntil: 'networkidle' });
    const doneButton = (title) => page.getByRole('button', { name: `Done: ${title}` });

    await step('Register for invoicing opens a form, and Done waits for the invoice email', async () => {
      await open();
      await doneButton('Register the customer for invoicing').click();
      await dialog().getByText('Still needed: Invoice email').waitFor();
      assert(await dialog().getByRole('button', { name: 'Done', exact: true }).isDisabled(), 'Done should be disabled');
      await page.waitForTimeout(400); // the dialog fades in
      await page.screenshot({ path: 'screenshots/guided-form.png' });
      await dialog().getByLabel('Invoice email').fill('not-an-email');
      assert(!(await dialog().getByRole('button', { name: 'Done', exact: true }).isDisabled()), 'Done should be enabled once the field is filled');
      await dialog().getByRole('button', { name: 'Done', exact: true }).click();
      await dialog().getByText('This value is not valid.').waitFor();
      assert((await taskOf('Register the customer for invoicing')).status === 'open', 'the task closed with a wrong email');
    });

    await step('a valid form completes the task and saves the answers on the company', async () => {
      await dialog().getByLabel('Invoice email').fill('ap@zz-guided.example');
      await dialog().getByLabel('Payment term (days)').fill('30');
      await dialog().getByRole('button', { name: 'Done', exact: true }).click();
      await dialog().waitFor({ state: 'detached' });
      const t = await until(() => taskOf('Register the customer for invoicing'), (x) => x.status === 'done', 'task not done');
      assert(t.answers === null && t.closing_note === null, `nothing is kept on the task: ${JSON.stringify(t.answers)}`);
      const c = await companyNow();
      assert(c.invoice_email === 'ap@zz-guided.example' && c.payment_term_days === 30 && c.customer_reference === null, JSON.stringify(c));
    });

    await step('the contract form keeps its answers on the task', async () => {
      await open();
      await doneButton('Prepare the contract and project set-up').click();
      await dialog().getByLabel('Contract signed date').fill('2027-01-03');
      await dialog().getByLabel('Note').fill('Signed by both parties');
      await dialog().getByRole('button', { name: 'Done', exact: true }).click();
      await dialog().waitFor({ state: 'detached' });
      const t = await until(() => taskOf('Prepare the contract and project set-up'), (x) => x.status === 'done', 'task not done');
      assert(t.answers.contract_signed_date === '2027-01-03' && t.answers.note === 'Signed by both parties' && !('contract_reference' in t.answers), JSON.stringify(t.answers));
    });

    await step('the handover changes the lead of the project and logs it', async () => {
      await open();
      await doneButton('Hand over to the delivery lead').click();
      await dialog().getByText('Still needed: Delivery lead, Handover note').waitFor();
      await dialog().getByRole('combobox', { name: 'Delivery lead' }).click();
      await page.getByRole('option', { name: newLead.name, exact: true }).click();
      await dialog().getByLabel('Handover note').fill('All yours');
      await dialog().getByRole('button', { name: 'Done', exact: true }).click();
      await dialog().waitFor({ state: 'detached' });
      const t = await until(() => taskOf('Hand over to the delivery lead'), (x) => x.status === 'done', 'task not done');
      assert(JSON.stringify(t.answers) === '{"handover_note":"All yours"}', JSON.stringify(t.answers));
      const [p] = await rest(`/projects?id=eq.${project.id}&select=lead_id`);
      assert(p.lead_id === newLead.id, 'lead not changed');
      const e = await rest(`/timeline_entries?project_id=eq.${project.id}&entry_type=eq.project_lead_changed&select=detail,opportunity_id`);
      assert(e.length === 1 && e[0].detail === `Project lead changed to ${newLead.name}` && e[0].opportunity_id === oppId, JSON.stringify(e));
    });

    await step('the win message needs the text that was sent, and keeps it as the note', async () => {
      await open();
      await doneButton('Announce the win internally').click();
      await dialog().getByText('Paste the text of the email you sent to mark this task done.').waitFor();
      assert(await dialog().getByRole('button', { name: 'Mark done', exact: true }).isDisabled(), 'Mark done should be disabled');
      await page.waitForTimeout(400); // the dialog fades in
      await page.screenshot({ path: 'screenshots/guided-win-message.png' });
      await dialog().getByPlaceholder('Paste the text of the email you sent…').fill('Hi all,\nwe won ZZ Guided Deal.');
      await dialog().getByRole('button', { name: 'Mark done', exact: true }).click();
      await dialog().waitFor({ state: 'detached' });
      const t = await until(() => taskOf('Announce the win internally'), (x) => x.status === 'done', 'task not done');
      assert(t.closing_note === 'Hi all,\nwe won ZZ Guided Deal.', JSON.stringify(t.closing_note));
    });

    await step('skipping a form task asks for a reason and saves nothing from its form', async () => {
      await open();
      await page.getByRole('button', { name: 'Skip: Hold the kickoff meeting with the customer' }).click();
      await dialog().getByLabel(/Reason/).fill('Customer postponed');
      await dialog().getByRole('button', { name: 'Skip task' }).click();
      await dialog().waitFor({ state: 'detached' });
      const t = await until(() => taskOf('Hold the kickoff meeting with the customer'), (x) => x.status === 'skipped', 'task not skipped');
      assert(t.answers === null, 'a skipped task has answers');
    });

    await step('My tasks opens the same form', async () => {
      await rest(`/process_tasks?id=eq.${(await taskOf('Communicate the win to the customer')).id}`, 'PATCH', { status: 'skipped', closed_at: new Date().toISOString(), closed_by: owner.id });
      // The kickoff meeting was skipped; add another open task with a form by reopening it for this check.
      await rest(`/process_tasks?id=eq.${(await taskOf('Hold the kickoff meeting with the customer')).id}`, 'PATCH', { status: 'open', closed_at: null, closed_by: null, closing_note: null });
      await page.goto(`${BASE}/tasks?user=${owner.id}`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Done: Hold the kickoff meeting with the customer' }).click();
      await dialog().getByLabel('Meeting date').fill('2027-01-10');
      await dialog().getByLabel('Attendees').fill('Anna, Ben');
      await dialog().getByRole('button', { name: 'Done', exact: true }).click();
      await dialog().waitFor({ state: 'detached' });
      const t = await until(() => taskOf('Hold the kickoff meeting with the customer'), (x) => x.status === 'done', 'task not done');
      assert(t.answers.meeting_date === '2027-01-10' && t.answers.attendees === 'Anna, Ben', JSON.stringify(t.answers));
    });

    await step('the database refuses to complete a task twice, and a lead without a project', async () => {
      const done = await taskOf('Prepare the contract and project set-up');
      await rpc('complete_guided_task', { p_task_id: done.id, p_note: null, p_answers: null, p_company: {}, p_lead: null, p_actor: 1, p_entries: [], p_project_entries: [] }).then(
        () => { throw new Error('a closed task was completed again'); },
        (e) => assert(String(e.message).includes('task_not_open'), e.message),
      );
      const open = await taskOf('Define the roles needed');
      await rest(`/projects?id=eq.${project.id}`, 'PATCH', { status: 'suspended', status_reason: 'ZZ test' });
      await rpc('complete_guided_task', { p_task_id: open.id, p_note: null, p_answers: null, p_company: {}, p_lead: owner.id, p_actor: 1, p_entries: [], p_project_entries: [] }).then(
        () => { throw new Error('a lead was set on a project that is not active'); },
        (e) => assert(String(e.message).includes('needs_project'), e.message),
      );
      assert((await taskOf('Define the roles needed')).status === 'open', 'the task closed');
    });

    await step('no page errors', async () => {
      assert(errors.length === 0, errors.join(' | '));
    });
  } catch (e) {
    report.fail('setup or crash', e.message);
  } finally {
    await browser.close();
    try {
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
      const left = (await rest('/companies?name=like.ZZ*&select=id')).length + (await rest('/projects?name=like.ZZ*&select=id')).length;
      report.info('cleanup done, scratch records left: ' + left);
    } catch (e) {
      report.fail('cleanup', e.message);
    }
    report.finish();
  }
});

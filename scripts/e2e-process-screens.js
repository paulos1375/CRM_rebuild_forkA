// End-to-end test of the process screens (spec/08, Views): the Processes overview, the process page
// with its tasks, stages, history and win message, My tasks, and the Processes cards.
//
// It needs the dev server running and the Supabase variables in .env.local. It creates its own
// scratch company, contact and opportunity (ZZ), wins the opportunity through the screen, and removes
// everything at the end. SHOTS=1 also saves screenshots in screenshots/.
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-process-screens.js
//
// BROWSER=webkit runs it in Safari's engine.
const { engine, BASE, rest, deleteProcessesOf, assert, createReport, run, gotoSettled } = require('./lib/e2e-helpers');

const report = createReport('e2e-process-screens');
const { step } = report;
const SHOTS = Boolean(process.env.SHOTS);

run(async () => {
  let companyId, contactId, oppId;
  const browser = await engine.launch({ headless: true });
  try {
    const [company] = await rest('/companies', 'POST', { name: 'ZZ Screens Co', website: 'zz-screens.example', owner_id: 1, relationship: 'prospect' });
    companyId = company.id;
    const [contact] = await rest('/contacts', 'POST', { first_name: 'Dana', last_name: 'Zeta', email: 'dana@zz-screens.example', company_id: companyId, owner_id: 1 });
    contactId = contact.id;
    const [prop] = await rest('/propositions?select=id&active=eq.true&limit=1');
    const [opp] = await rest('/opportunities', 'POST', {
      name: 'ZZ Screens Deal', company_id: companyId, owner_id: 2, stage: 'negotiation', deal_value: 125000, win_percentage: 60,
      expected_close_date: '2027-06-01', project_start_date: '2027-07-01', project_end_date: '2027-12-01',
    });
    oppId = opp.id;
    await rest('/opportunity_propositions', 'POST', { opportunity_id: oppId, proposition_id: prop.id });
    await rest('/opportunity_contacts', 'POST', { opportunity_id: oppId, contact_id: contactId, role: 'decision_maker' });

    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    if (engine.name() === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const page = await context.newPage();
    report.watch(page);
    const errors = [];
    // React's dev-only profiling throws "negative time stamp" in flushComponentPerformance, a framework issue.
    page.on('pageerror', (e) => {
      if (String(e.stack || '').includes('flushComponentPerformance')) return;
      if (/Load failed|__nextjs_original-stack-frames/.test(String(e))) return; // the dev overlay in Safari's engine
      errors.push(String(e).slice(0, 160));
    });
    const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `screenshots/process-${name}.png`, fullPage: true }); };
    const dialog = () => page.getByRole('dialog');
    const process = async () => (await rest(`/processes?opportunity_id=eq.${oppId}&select=*&order=id.desc`))[0];
    const taskRow = async (title) => (await rest(`/process_tasks?process_id=eq.${(await process()).id}&title=eq.${encodeURIComponent(title)}&select=*`))[0];
    const until = async (read, ok, msg) => {
      for (let i = 0; i < 60; i++) { const v = await read(); if (ok(v)) return v; await page.waitForTimeout(150); }
      throw new Error(msg);
    };
    // The selected step is the focus area of the process page; steps are chosen in the column (spec/12 rule 12).
    const focus = () => page.locator('section[aria-labelledby="focus-title"]');
    const column = () => page.getByRole('navigation', { name: 'Steps of the process' });
    const openStep = async (title) => {
      await column().getByRole('link', { name: title }).click();
      await focus().getByRole('heading', { name: title }).waitFor();
    };
    const choose = async (name, option) => {
      await page.getByRole('combobox', { name }).click();
      await page.getByRole('option', { name: option, exact: true }).click();
    };

    // ---- win the opportunity through the screen
    await page.goto(`${BASE}/opportunities/${oppId}`, { waitUntil: 'networkidle' });
    await choose('Stage', 'Won');
    await dialog().waitFor();
    await dialog().getByRole('combobox', { name: 'Closing reason' }).click();
    await page.getByRole('option', { name: 'Other', exact: true }).click();
    await dialog().getByLabel('Closing note').fill('ZZ test');
    await dialog().getByRole('button', { name: 'Move to Won' }).click();
    await dialog().waitFor({ state: 'detached' });
    await until(process, (p) => p, 'no process started');
    const pid = (await process()).id;

    await step('the overview lists the running process with its open tasks and progress', async () => {
      await page.goto(`${BASE}/processes?owner=all`, { waitUntil: 'networkidle' });
      const row = page.getByRole('row').filter({ hasText: 'ZZ Screens Deal' });
      await row.waitFor();
      const txt = await row.innerText();
      assert(txt.includes('Kickoff, 3 open: Announce the win internally, Communicate the win to the customer'), `open tasks cell wrong: ${txt}`);
      assert(txt.includes('0 of 9'), 'progress should be 0 of 9');
      assert((await page.locator('main').innerText()).includes('completed this quarter'), 'summary line missing');
      await shot('overview');
    });

    await step('the tabs and the filters work and live in the URL', async () => {
      await page.getByRole('link', { name: 'Completed' }).click();
      await page.waitForURL(/tab=completed/);
      assert((await page.getByRole('row').filter({ hasText: 'ZZ Screens Deal' }).count()) === 0, 'a running process shows under Completed');
      await page.goto(`${BASE}/processes?owner=all&stage=start`, { waitUntil: 'networkidle' });
      assert((await page.getByRole('row').filter({ hasText: 'ZZ Screens Deal' }).count()) === 0, 'stage filter did not exclude Kickoff');
      await page.goto(`${BASE}/processes?owner=all&stage=kickoff`, { waitUntil: 'networkidle' });
      assert((await page.getByRole('row').filter({ hasText: 'ZZ Screens Deal' }).count()) === 1, 'stage filter excluded Kickoff');
    });

    await step('the process page lists the stages and steps in a column, opens on the next open task, and has no Complete stage button', async () => {
      await page.goto(`${BASE}/processes/${pid}`, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'ZZ Screens Deal' }).waitFor();
      assert((await column().getByRole('heading').count()) === 3, 'the column should have three stages');
      assert((await column().getByRole('link').count()) === 10, 'nine tasks and Collected so far');
      await focus().getByRole('heading', { name: 'Announce the win internally' }).waitFor();
      assert((await column().getByRole('link', { name: 'Announce the win internally' }).getAttribute('aria-current')) === 'step', 'the selected step should be marked');
      assert((await page.getByRole('button', { name: 'Complete stage' }).count()) === 0, 'a stage completes by itself, so there is no Complete stage button while tasks are open');
      assert((await page.getByRole('button', { name: /^Done: / }).count()) === 0, 'the page has no Done button per task any more');
      await shot('page');
    });

    await step('the win message fills the text, and the pasted text of the sent email is kept as the note', async () => {
      const subject = await focus().getByLabel('Subject').inputValue();
      const body = await focus().getByLabel('Message').inputValue();
      assert(subject === 'We won ZZ Screens Deal at ZZ Screens Co', `subject: ${subject}`);
      assert(body.includes('with a value of €125,000') && body.includes('Dana Zeta (Decision maker)') && body.includes('Expected close date: 1 Jun 2027.'), `body: ${body}`);
      await shot('message');
      await focus().getByRole('button', { name: 'Copy', exact: true }).click();
      assert(await focus().getByRole('button', { name: 'Mark done', exact: true }).isDisabled(), 'Mark done needs the text that was sent');
      await focus().getByPlaceholder('Paste the text of the email you sent…').fill('We won ZZ Screens Deal. Good news for everyone.');
      await focus().getByRole('button', { name: 'Mark done', exact: true }).click();
      const t = await until(() => taskRow('Announce the win internally'), (x) => x.status === 'done', 'task not done');
      assert(t.closing_note === 'We won ZZ Screens Deal. Good news for everyone.', 'note should hold the pasted text');
      // The page moves on to the next open task by itself.
      await focus().getByRole('heading', { name: 'Communicate the win to the customer' }).waitFor();
    });

    await step('the external message lists the decision maker address', async () => {
      await focus().getByText('dana@zz-screens.example').waitFor();
      assert((await focus().getByLabel('Message').inputValue()).startsWith('Thank you for choosing us for ZZ Screens Deal'), 'external text wrong');
    });

    await step('a win message task needs the sent text, and the done task shows what was sent', async () => {
      assert(await focus().getByRole('button', { name: 'Mark done', exact: true }).isDisabled(), 'Mark done should wait for the text');
      await focus().getByPlaceholder('Paste the text of the email you sent…').fill('Called the sponsor');
      await focus().getByRole('button', { name: 'Mark done', exact: true }).click();
      await until(() => taskRow('Communicate the win to the customer'), (x) => x.status === 'done', 'not stored as done');
      await openStep('Communicate the win to the customer');
      await focus().getByText('Called the sponsor').waitFor();
      assert((await focus().getByRole('button', { name: 'Mark done' }).count()) === 0, 'a done task offers no form');
    });

    await step('a mandatory task needs a reason to be skipped', async () => {
      await openStep('Register the customer for invoicing');
      await focus().getByRole('button', { name: 'Skip: Register the customer for invoicing' }).click();
      await dialog().getByRole('button', { name: 'Skip task' }).click();
      await dialog().getByRole('alert').waitFor();
      assert((await taskRow('Register the customer for invoicing')).status === 'open', 'skipped without a reason');
      await dialog().getByLabel('Reason').fill('Handled by finance already');
      await dialog().getByRole('button', { name: 'Skip task' }).click();
      await dialog().waitFor({ state: 'detached' });
      const t = await until(() => taskRow('Register the customer for invoicing'), (x) => x.status === 'skipped', 'not skipped');
      assert(t.closing_note === 'Handled by finance already', 'reason not kept');
    });

    await step('skipping the last open mandatory task completes the stage by itself and the page follows', async () => {
      await until(process, (p) => p.stage === 'scheduling', 'the stage did not advance by itself');
      await column().locator('section').filter({ hasText: 'Scheduling' }).getByText('Current stage').waitFor();
      assert((await page.getByRole('button', { name: 'Complete stage' }).count()) === 0, 'no Complete stage button is needed');
      const entries = await rest(`/timeline_entries?process_id=eq.${pid}&entry_type=eq.process_stage_completed&select=detail,actor_id`);
      assert(entries.length === 1 && entries[0].detail === 'Stage completed: Kickoff' && entries[0].actor_id !== null, JSON.stringify(entries));
    });

    await step('an added task is optional and can be reassigned and rescheduled', async () => {
      await page.getByRole('button', { name: 'Add task' }).click();
      await dialog().getByLabel('Title').fill('ZZ Call the CFO');
      await dialog().getByLabel('Due date').fill('2026-12-31');
      await dialog().getByRole('button', { name: 'Add task', exact: true }).click();
      await dialog().waitFor({ state: 'detached' });
      const t = await until(() => taskRow('ZZ Call the CFO'), (x) => x, 'task not added');
      assert(t.mandatory === false && t.due_date === '2026-12-31', 'added task wrong');
      await openStep('ZZ Call the CFO');
      await page.getByLabel('Due date of ZZ Call the CFO').fill('2027-01-15');
      await page.getByLabel('Due date of ZZ Call the CFO').blur();
      await until(() => taskRow('ZZ Call the CFO'), (x) => x.due_date === '2027-01-15', 'due date not saved');
      await choose('Assignee of ZZ Call the CFO', (await rest('/app_users?select=name&id=eq.1'))[0].name);
      await until(() => taskRow('ZZ Call the CFO'), (x) => x.assignee_id === 1, 'assignee not saved');
    });

    await step('the History shows the stages, the tasks with timing, and the events', async () => {
      await page.getByRole('heading', { name: 'Between them' }).waitFor();
      await page.getByText(/reassigned from/).first().waitFor();
      const txt = await page.locator('main').innerText();
      assert(txt.includes('Stage completed: Kickoff'), 'timeline lacks the stage entry');
      assert(/On time/.test(txt), 'tasks should show on time');
      assert(/reassigned from/.test(txt), 'events should list the reassignment');
      await shot('history');
    });

    await step('the opportunity and company pages show the Processes card', async () => {
      await page.goto(`${BASE}/opportunities/${oppId}`, { waitUntil: 'networkidle' });
      await page.getByRole('link', { name: 'Project start' }).first().waitFor();
      assert((await page.getByText(/Scheduling\. \d+ of \d+ mandatory tasks done/).count()) >= 1, 'card lacks stage and progress');
      await page.goto(`${BASE}/companies/${companyId}`, { waitUntil: 'networkidle' });
      await page.getByRole('link', { name: 'Project start' }).first().waitFor();
      await shot('company');
    });

    await step('My tasks groups open tasks and Open task leads to the step', async () => {
      await page.goto(`${BASE}/tasks?user=2`, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: /Due today|This week|Later|Overdue/ }).first().waitFor();
      assert((await page.getByText('ZZ Screens Deal').count()) >= 1, 'the task of the process is not listed');
      assert((await page.getByRole('heading', { name: /Completed in the last 14 days/ }).count()) === 1, 'recent section missing');
      await shot('my-tasks');
      const title = 'Confirm the agreed delivery dates';
      // A task that collects something has no Done button in the list: it opens its step on the process page (spec/12).
      assert((await page.getByRole('button', { name: `Done: ${title}` }).count()) === 0, 'the dates task should not have a Done button in My tasks');
      await page.getByRole('link', { name: `Open task: ${title}` }).click();
      await page.waitForURL(/\/processes\/\d+\?task=\d+/);
      await focus().getByRole('heading', { name: title }).waitFor();
      await focus().getByLabel('Start date').waitFor();
      await focus().getByRole('button', { name: 'Done', exact: true }).click();
      await until(() => taskRow(title), (x) => x.status === 'done', 'not done from the step');
    });

    await step('an overdue task shows in the navigation count and in the Overdue group', async () => {
      const t = await taskRow('Define the roles needed');
      await rest(`/process_tasks?id=eq.${t.id}`, 'PATCH', { due_date: '2026-12-01', assignee_id: 1 });
      await page.context().addCookies([{ name: 'crm_user_id', value: '1', url: BASE }]);
      await page.goto(`${BASE}/tasks`, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: /^Overdue/ }).waitFor();
      await page.getByRole('link', { name: /My tasks\s*\d+ overdue/ }).waitFor();
      await page.goto(`${BASE}/processes?owner=all&overdue=1`, { waitUntil: 'networkidle' });
      assert((await page.getByRole('row').filter({ hasText: 'ZZ Screens Deal' }).count()) === 1, 'overdue filter should list it');
      await page.getByRole('row').filter({ hasText: 'ZZ Screens Deal' }).getByText('Overdue').waitFor();
    });

    await step('cancelling needs a reason, ends the process and makes the page read-only', async () => {
      await page.goto(`${BASE}/processes/${pid}`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Cancel process' }).click();
      await dialog().getByRole('button', { name: 'Cancel process' }).click();
      await dialog().getByRole('alert').waitFor();
      assert((await process()).status === 'running', 'cancelled without a reason');
      await dialog().getByLabel('Reason').fill('Customer withdrew');
      await dialog().getByRole('button', { name: 'Cancel process' }).click();
      await dialog().waitFor({ state: 'detached' });
      await until(process, (p) => p.status === 'cancelled', 'not cancelled');
      await page.getByRole('status').filter({ hasText: 'Cancelled. Reason: Customer withdrew' }).waitFor();
      assert((await page.getByRole('button', { name: 'Done', exact: true }).count()) === 0, 'a cancelled process still offers Done');
      await page.getByRole('heading', { name: 'Collected so far', level: 2 }).waitFor();
      assert((await page.getByRole('button', { name: 'Complete stage' }).count()) === 0, 'a cancelled process still offers Complete stage');
      await shot('cancelled');
      await page.goto(`${BASE}/processes?owner=all&tab=cancelled`, { waitUntil: 'networkidle' });
      const row = page.getByRole('row').filter({ hasText: 'ZZ Screens Deal' });
      await row.waitFor();
      assert((await row.innerText()).includes('Ended in Scheduling'), 'cancelled row should say where it ended');
    });

    await step('an unknown process is not found', async () => {
      await page.goto(`${BASE}/processes/99999999`, { waitUntil: 'networkidle' });
      await page.getByText(/could not be found|not found|404/i).first().waitFor();
      await page.goto(`${BASE}/processes/abc`, { waitUntil: 'networkidle' });
      await page.getByText(/could not be found|not found|404/i).first().waitFor();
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
        await rest(`/opportunity_contacts?opportunity_id=eq.${oppId}`, 'DELETE');
        await rest(`/opportunity_propositions?opportunity_id=eq.${oppId}`, 'DELETE');
        await rest(`/opportunities?id=eq.${oppId}`, 'DELETE');
      }
      if (contactId) {
        await rest(`/timeline_entries?contact_id=eq.${contactId}`, 'DELETE');
        await rest(`/contacts?id=eq.${contactId}`, 'DELETE');
      }
      if (companyId) {
        await rest(`/timeline_entries?company_id=eq.${companyId}`, 'DELETE');
        await rest(`/companies?id=eq.${companyId}`, 'DELETE');
      }
      const left = await rest('/companies?name=eq.ZZ%20Screens%20Co&select=id');
      report.info('cleanup done, scratch companies left: ' + left.length);
    } catch (e) {
      report.fail('cleanup', e.message);
    }
    report.finish();
  }
});

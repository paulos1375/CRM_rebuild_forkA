// End-to-end test of the RFP response (spec/processes/process-rfp-response.md, slice 21 step 1): the flag and the
// details dialog, the 14 days rule, the tasks counted from the key dates, the flag locked while the process runs,
// Change dates (tasks move, tasks moved by hand stay, presentation tasks appear, the date cannot be cleared), an RFP
// created from the New opportunity form with no question round, escalation after one day, Lost cancelling and
// Won not cancelling, and the models page.
//
// It needs the dev server running with a cron secret, the Supabase variables in .env.local and the rfp_response
// migration applied. It creates its own scratch company and opportunities (ZZ) and removes them at the end.
//
//   CRON_SECRET=e2e-secret npm run dev
//   set -a; . ./.env.local; set +a; CRON_SECRET=e2e-secret \
//     node .claude/skills/playwright-skill/run.js scripts/e2e-rfp.js
//
// Without CRON_SECRET the escalation step is skipped. BROWSER=webkit runs it in Safari's engine.
const { engine, BASE, rest, createScratchOpportunity, deleteScratchOpportunity, deleteScratchCompany, moveStage, assert, createReport, run, gotoSettled } = require('./lib/e2e-helpers');

const report = createReport('e2e-rfp');
const { step } = report;
const SECRET = process.env.CRON_SECRET;

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date());
const addDays = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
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
  let companyId;
  const oppIds = [];
  const t0 = today();
  const browser = await engine.launch({ headless: true });
  try {
    const users = await rest('/app_users?select=id,name&order=id.asc');
    const nameOf = (id) => users.find((u) => u.id === id).name;
    const [company] = await rest('/companies', 'POST', { name: 'ZZ RFP Co', owner_id: 1, relationship: 'prospect' });
    companyId = company.id;
    const makeOpp = async (name) => {
      const id = await createScratchOpportunity(companyId, name);
      oppIds.push(id);
      return id;
    };
    const mainOpp = await makeOpp('ZZ RFP Main');
    const wonOpp = await makeOpp('ZZ RFP Won');

    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addCookies([{ name: 'crm_user_id', value: '1', url: BASE }]); // the first user acts
    const page = await context.newPage();
    report.watch(page);
    const dialog = () => page.getByRole('dialog');
    const processesOf = (id, type = 'rfp_response') => rest(`/processes?opportunity_id=eq.${id}&type=eq.${type}&select=*&order=id.asc`);
    const tasksOf = (processId) => rest(`/process_tasks?process_id=eq.${processId}&select=*&order=id.asc`);
    const oppOf = async (id) => (await rest(`/opportunities?id=eq.${id}&select=rfp,stage`))[0];
    const taskDue = (tasks, key) => tasks.find((t) => t.template_key === key)?.due_date;
    const fillDetails = async ({ submission, question, presentation, noQuestions }) => {
      await dialog().getByLabel('Submission deadline').fill(submission);
      if (noQuestions) await dialog().getByRole('checkbox', { name: 'This RFP has no question round' }).click();
      else if (question !== undefined) await dialog().getByLabel('Question deadline').fill(question);
      if (presentation) await dialog().getByLabel('Presentation date (optional)').fill(presentation);
      await dialog().getByRole('combobox', { name: 'Who reviews the response' }).click();
      await page.getByRole('option', { name: nameOf(2), exact: true }).click();
      await dialog().getByRole('combobox', { name: 'Who approves the price and terms' }).click();
      await page.getByRole('option', { name: nameOf(3), exact: true }).click();
    };

    const submission = addDays(t0, 20);
    const question = addDays(t0, 8);
    let process;

    await step('Start process does not list an RFP response while the flag is not set', async () => {
      await gotoSettled(page, `${BASE}/opportunities/${mainOpp}`);
      await page.getByRole('button', { name: 'Start process' }).click();
      await dialog().getByRole('combobox', { name: 'Process' }).click();
      assert((await page.getByRole('option', { name: 'RFP response' }).count()) === 0, 'RFP response listed without the flag');
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
    });

    await step('ticking the flag asks for the details, and a submission deadline under 14 days is refused', async () => {
      await gotoSettled(page, `${BASE}/opportunities/${mainOpp}`);
      await page.getByRole('checkbox', { name: 'This is a formal RFP' }).click();
      await dialog().getByRole('heading', { name: 'RFP details' }).waitFor();
      await fillDetails({ submission: addDays(t0, 10), question: addDays(t0, 5) });
      await dialog().getByRole('button', { name: 'Start RFP response' }).click();
      await dialog().getByText(/at least 14 days/).waitFor();
      assert((await processesOf(mainOpp)).length === 0 && (await oppOf(mainOpp)).rfp === false, 'a refused start left something behind');
    });

    await step('the details start the RFP response: the flag, the key dates and the 16 tasks', async () => {
      await dialog().getByLabel('Submission deadline').fill(submission);
      await dialog().getByLabel('Question deadline').fill(question);
      await dialog().getByRole('button', { name: 'Start RFP response' }).click();
      await dialog().waitFor({ state: 'detached' });
      for (let i = 0; i < 60 && (await processesOf(mainOpp)).length === 0; i++) await page.waitForTimeout(150);
      [process] = await processesOf(mainOpp);
      assert(process && process.status === 'running' && process.stage === 'qualify' && process.owner_id === 1, 'wrong process');
      assert(process.question_round === true && process.question_deadline === question && process.submission_deadline === submission && process.presentation_date === null, 'wrong key dates');
      assert((await oppOf(mainOpp)).rfp === true, 'the flag was not set');
      const tasks = await tasksOf(process.id);
      assert(tasks.length === 16, `expected 16 tasks, got ${tasks.length}`);
      assert(tasks.find((t) => t.template_key === 'review_response').assignee_id === 2 && tasks.find((t) => t.template_key === 'approve_price').assignee_id === 3, 'reviews are not with the reviewer and the approver');
      assert(tasks.filter((t) => t.assignee_id === 1).length === 14, 'the other tasks belong to the owner');
    });

    await step('due dates are counted from the key dates, the decision from the earlier of the two', async () => {
      const tasks = await tasksOf(process.id);
      assert(taskDue(tasks, 'submit_response') === addDays(submission, -1), 'submit');
      assert(taskDue(tasks, 'write_price') === addDays(submission, -7), 'price');
      assert(taskDue(tasks, 'collect_questions') === addDays(question, -4), 'collect');
      assert(taskDue(tasks, 'process_answers') === addDays(question, 5), 'answers');
      assert(taskDue(tasks, 'follow_up_evaluation') === addDays(submission, 10), 'follow up');
      assert(taskDue(tasks, 'register_rfp') === addDays(t0, 1), 'register');
      assert(taskDue(tasks, 'decide_bid') === addDays(t0, 5), `decide: ${taskDue(tasks, 'decide_bid')}`); // 5 days after start is earlier than 2 days before the question deadline (t0 + 6)
      assert(tasks.find((t) => t.template_key === 'submit_response').escalate_after_days === 1, 'the reply tasks escalate after one day');
      assert(tasks.find((t) => t.template_key === 'register_rfp').escalate_after_days === null, 'the other tasks keep the usual days');
      const e = await rest(`/timeline_entries?opportunity_id=eq.${mainOpp}&select=entry_type,detail`);
      assert(e.some((x) => x.entry_type === 'rfp_changed') && e.some((x) => x.entry_type === 'process_started'), 'the timeline lacks the flag or the start');
    });

    await step('the flag is locked while the process runs, in the page and in the database', async () => {
      await gotoSettled(page, `${BASE}/opportunities/${mainOpp}`);
      const box = page.getByRole('checkbox', { name: 'This is a formal RFP' });
      assert(await box.isDisabled(), 'the flag can be unticked');
      await page.getByText('Cancel the RFP response to remove the flag').waitFor();
      await rejects(rest(`/opportunities?id=eq.${mainOpp}`, 'PATCH', { rfp: false }), 'rfp_locked');
    });

    await step('Start process lists no second RFP response, but the process shows on the opportunity', async () => {
      await page.getByText('RFP response', { exact: true }).first().waitFor();
      await page.getByRole('button', { name: 'Start process' }).click();
      await dialog().getByRole('combobox', { name: 'Process' }).click();
      assert((await page.getByRole('option', { name: 'RFP response' }).count()) === 0, 'a second RFP response is offered');
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
    });

    await step('the process page shows the key dates', async () => {
      await gotoSettled(page, `${BASE}/processes/${process.id}`);
      await page.getByText('Question deadline:').waitFor();
      await page.getByText('Submission deadline:').waitFor();
      await page.getByText('Presentation date:').waitFor();
      await page.getByText('Not set').first().waitFor();
      const column = page.getByRole('navigation', { name: /steps/i });
      for (const name of [/^Qualify/, /^Ask questions/, /^Reply/, /^Present/]) await column.getByRole('heading', { name }).waitFor();
    });

    await step('Change dates moves open template tasks, but not a task whose due date was changed by hand', async () => {
      const tasks = await tasksOf(process.id);
      const price = tasks.find((t) => t.template_key === 'write_price');
      await rpc('update_process_task', { p_task_id: price.id, p_fields: { due_date: addDays(submission, -3) }, p_actor: 1, p_entries: [] });
      assert((await tasksOf(process.id)).find((t) => t.id === price.id).moved_by_hand === true, 'the hand move is not marked');
      await page.getByRole('button', { name: 'Change dates' }).click();
      await dialog().getByLabel('Submission deadline').fill(addDays(submission, -4));
      await dialog().getByRole('button', { name: 'Save dates' }).click();
      await dialog().waitFor({ state: 'detached' });
      for (let i = 0; i < 60 && (await processesOf(mainOpp))[0].submission_deadline !== addDays(submission, -4); i++) await page.waitForTimeout(150);
      const after = await tasksOf(process.id);
      const newSubmission = addDays(submission, -4);
      assert(taskDue(after, 'submit_response') === addDays(newSubmission, -1), 'the submit task did not move');
      assert(taskDue(after, 'write_legal') === addDays(newSubmission, -6), 'the legal task did not move');
      assert(taskDue(after, 'write_price') === addDays(submission, -3), 'a task moved by hand was moved');
      assert(taskDue(after, 'collect_questions') === addDays(question, -4), 'a task of another date moved');
      const moves = await rest(`/timeline_entries?opportunity_id=eq.${mainOpp}&entry_type=eq.task_due_date_changed&select=detail`);
      assert(moves.length >= 7 && moves.every((m) => m.detail.startsWith('Due date of "')), `expected one entry per moved task, got ${moves.length}`);
      const changed = await rest(`/timeline_entries?opportunity_id=eq.${mainOpp}&entry_type=eq.rfp_dates_changed&select=detail`);
      assert(changed.length === 1 && changed[0].detail.startsWith('Key dates changed: Submission deadline'), 'no entry for the dates');
    });

    await step('a presentation date adds three tasks, and cannot be cleared again', async () => {
      const presentation = addDays(submission, 30);
      await page.getByRole('button', { name: 'Change dates' }).click();
      await dialog().getByLabel('Presentation date').fill(presentation);
      await dialog().getByRole('button', { name: 'Save dates' }).click();
      await dialog().waitFor({ state: 'detached' });
      for (let i = 0; i < 60 && (await tasksOf(process.id)).length < 19; i++) await page.waitForTimeout(150);
      const tasks = await tasksOf(process.id);
      assert(tasks.length === 19, `expected 19 tasks, got ${tasks.length}`);
      assert(taskDue(tasks, 'prepare_presentation') === addDays(presentation, -5) && taskDue(tasks, 'hold_presentation') === presentation && taskDue(tasks, 'note_outcome') === addDays(presentation, 3), 'wrong presentation due dates');
      await page.getByRole('button', { name: 'Change dates' }).click();
      await dialog().getByText(/can be changed, not removed/).waitFor();
      await dialog().getByLabel('Presentation date').fill('');
      await dialog().getByRole('button', { name: 'Save dates' }).click();
      await dialog().getByText('This field is required.').waitFor();
      await page.keyboard.press('Escape');
      assert((await processesOf(mainOpp))[0].presentation_date === presentation, 'the presentation date was cleared');
    });

    await step('a question deadline after the submission deadline is refused', async () => {
      await page.getByRole('button', { name: 'Change dates' }).click();
      await dialog().getByLabel('Question deadline').fill(addDays(submission, 5));
      await dialog().getByRole('button', { name: 'Save dates' }).click();
      await dialog().getByText(/cannot be after the submission deadline/).waitFor();
      await page.keyboard.press('Escape');
    });

    if (!SECRET) {
      report.skip('a reply task escalates the process one day after its due date (set CRON_SECRET)');
    } else {
      await step('a reply task escalates the process after one day, another task only after three', async () => {
        const tasks = await tasksOf(process.id);
        const submit = tasks.find((t) => t.template_key === 'submit_response');
        const register = tasks.find((t) => t.template_key === 'register_rfp');
        await rest(`/process_tasks?id=in.(${submit.id},${register.id})`, 'PATCH', { due_date: addDays(t0, -2) });
        const res = await fetch(`${BASE}/api/cron/check-overdue`, { headers: { Authorization: `Bearer ${SECRET}` } });
        assert(res.status === 200, `expected 200, got ${res.status}`);
        const after = await tasksOf(process.id);
        assert(after.find((t) => t.id === submit.id).escalated_at, 'the reply task did not escalate');
        assert(!after.find((t) => t.id === register.id).escalated_at, 'a task of 2 days overdue escalated with the usual 3 days');
        assert((await processesOf(mainOpp))[0].escalated === true, 'the process is not marked escalated');
      });
    }

    await step('losing the opportunity cancels the RFP response, and then the flag can be unticked', async () => {
      await moveStage(page, mainOpp, 'Lost');
      const [cancelled] = await processesOf(mainOpp);
      assert(cancelled.status === 'cancelled' && cancelled.cancel_reason === 'Opportunity no longer open', `not cancelled correctly: ${cancelled.status} ${cancelled.cancel_reason}`);
      const e = await rest(`/timeline_entries?opportunity_id=eq.${mainOpp}&entry_type=eq.process_cancelled&select=detail`);
      assert(e.some((x) => x.detail === 'RFP response cancelled. Reason: Opportunity no longer open'), JSON.stringify(e));
      // The flag stays on a Lost opportunity and can be removed once the process has ended.
      assert((await oppOf(mainOpp)).rfp === true, 'the flag was removed by the loss');
      await gotoSettled(page, `${BASE}/opportunities/${mainOpp}`);
      const box = page.getByRole('checkbox', { name: 'This is a formal RFP' });
      assert(!(await box.isDisabled()), 'the flag stays locked after the process ended');
      await box.click();
      for (let i = 0; i < 60 && (await oppOf(mainOpp)).rfp; i++) await page.waitForTimeout(150);
      assert((await oppOf(mainOpp)).rfp === false, 'the flag was not removed');
    });

    await step('an RFP opportunity from the New opportunity form with no question round', async () => {
      await gotoSettled(page, `${BASE}/opportunities`);
      await page.getByRole('button', { name: 'Add opportunity' }).click();
      await dialog().getByLabel('Name').fill('ZZ RFP Created');
      await dialog().getByRole('combobox', { name: 'Company' }).click();
      await page.getByRole('option', { name: 'ZZ RFP Co', exact: true }).click();
      await dialog().getByRole('checkbox', { name: 'This is a formal RFP' }).click();
      await dialog().getByLabel('Submission deadline').waitFor();
      await fillDetails({ submission: addDays(t0, 10), noQuestions: true });
      await dialog().getByRole('button', { name: 'Create opportunity' }).click();
      await dialog().getByText(/at least 14 days/).waitFor();
      const none = await rest(`/opportunities?name=eq.${encodeURIComponent('ZZ RFP Created')}&select=id`);
      assert(none.length === 0, 'an opportunity was created although the details were refused');
      await dialog().getByLabel('Submission deadline').fill(addDays(t0, 30));
      await dialog().getByRole('button', { name: 'Create opportunity' }).click();
      await page.waitForURL(/\/opportunities\/\d+/);
      const [created] = await rest(`/opportunities?name=eq.${encodeURIComponent('ZZ RFP Created')}&select=id,rfp,stage`);
      oppIds.push(created.id);
      assert(created.rfp === true && created.stage === 'new', 'the opportunity is not a new RFP');
      const [p] = await processesOf(created.id);
      assert(p.question_round === false && p.question_deadline === null && p.submission_deadline === addDays(t0, 30), 'wrong key dates');
      const tasks = await tasksOf(p.id);
      assert(tasks.length === 13 && tasks.every((t) => t.stage !== 'questions'), `expected 13 tasks and an empty question stage, got ${tasks.length}`);
      assert(taskDue(tasks, 'decide_bid') === addDays(t0, 5), 'the decision is due 5 days after the start without a question round');
    });

    await step('winning keeps a running RFP response', async () => {
      await rpc('start_rfp_response', {
        p_opportunity_id: wonOpp,
        p_actor: 1,
        p_start: {
          owner_id: 1, new_customer: false, template_version: 1, question_round: false, question_deadline: null, submission_deadline: addDays(t0, 30), presentation_date: null,
          tasks: [{ template_key: 'register_rfp', stage: 'qualify', title: 'Register the RFP', mandatory: true, assignee_id: 1, due_date: addDays(t0, 1), independent_review: false, escalate_after_days: null }],
          entry: { entry_type: 'process_started', detail: 'RFP response started: 1 tasks' },
        },
      });
      await moveStage(page, wonOpp, 'Won');
      const [p] = await processesOf(wonOpp);
      assert(p.status === 'running', 'winning cancelled the RFP response');
      assert((await processesOf(wonOpp, 'project_start')).length === 1, 'no project start');
      await gotoSettled(page, `${BASE}/opportunities/${wonOpp}`);
      assert(await page.getByRole('checkbox', { name: 'This is a formal RFP' }).isDisabled(), 'the flag of a running RFP response can be unticked');
    });

    await step('the database refuses a start on a Won opportunity and key dates out of order', async () => {
      await rejects(rpc('start_rfp_response', { p_opportunity_id: wonOpp, p_actor: 1, p_start: { owner_id: 1, new_customer: false, template_version: 1, tasks: [], entry: { entry_type: 'process_started', detail: 'x' } } }), 'opportunity_not_open');
      const [p] = await processesOf(wonOpp);
      await rejects(rest(`/processes?id=eq.${p.id}`, 'PATCH', { question_round: true, question_deadline: addDays(t0, 40) }), '23514');
    });

    await step('the models page draws the RFP response with its date-based due dates', async () => {
      await gotoSettled(page, `${BASE}/processes/models`);
      const card = page.getByRole('list', { name: /Stages and tasks of RFP response/ });
      await card.waitFor();
      for (const stage of ['Qualify', 'Ask questions', 'Reply', 'Present']) await card.getByRole('heading', { name: stage }).waitFor();
      await card.getByText('Due 1 day before the submission deadline').first().waitFor();
      await card.getByText(/Due the earlier of 5 days after the start and 2 days before the question deadline/).waitFor();
      await card.getByText('Only with a question round').first().waitFor();
      await card.getByText('Added when a presentation date is set').first().waitFor();
    });
  } catch (e) {
    report.fail('setup or crash', e.message);
  } finally {
    await browser.close();
    try {
      for (const id of oppIds) await deleteScratchOpportunity(id);
      const left = companyId ? await deleteScratchCompany(companyId, 'ZZ RFP Co') : 0;
      report.info('cleanup done, scratch companies left: ' + left);
    } catch (e) {
      report.fail('cleanup', e.message);
    }
    report.finish();
  }
});

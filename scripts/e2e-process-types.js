// End-to-end test of the process types (spec/10): losing an opportunity starts a lost deal follow-up and
// leaving Lost cancels it, a proposal review is started by hand and never cancelled by a stage change, only
// one of a type runs at once, the owner of a process never does its independent review (the stored functions
// and the database refuse it), and the process page shows the stages of its own type.
//
// It needs the dev server running, the Supabase variables in .env.local and the process_types migration applied.
// It creates its own scratch company and opportunities (ZZ) and removes them at the end.
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-process-types.js
//
// BROWSER=webkit runs it in Safari's engine, BASE_URL points it at another dev server.
const { engine, BASE, rest, deleteProcessesOf, assert, createReport, run } = require('./lib/e2e-helpers');

const report = createReport('e2e-process-types');
const { step } = report;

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

// The plan of a proposal review start, as the application sends it to start_manual_process.
function reviewPlan(ownerId, reviewerId) {
  const t = today();
  const task = (template_key, stage, title, days, assignee_id, independent_review = false) => ({
    template_key, stage, title, mandatory: true, assignee_id, due_date: addDays(t, days), independent_review,
  });
  return {
    owner_id: ownerId,
    new_customer: false,
    template_version: 1,
    tasks: [
      task('write_proposal', 'prepare', 'Write the proposal', 5, ownerId),
      task('estimate_effort', 'prepare', 'Estimate effort and price', 5, ownerId),
      task('review_proposal', 'review', 'Review the proposal', 7, reviewerId, true),
      task('send_proposal', 'send', 'Send the proposal to the customer', 10, ownerId),
      task('follow_up_proposal', 'send', 'Follow up with the customer', 17, ownerId),
    ],
    entry: { entry_type: 'process_started', detail: 'Proposal review started: 5 tasks' },
  };
}

run(async () => {
  let companyId;
  const oppIds = [];
  const browser = await engine.launch({ headless: true });
  try {
    const [company] = await rest('/companies', 'POST', { name: 'ZZ Types Co', owner_id: 1, relationship: 'prospect' });
    companyId = company.id;
    const [prop] = await rest('/propositions?select=id&active=eq.true&limit=1');
    const makeOpp = async (name) => {
      const [o] = await rest('/opportunities', 'POST', {
        name, company_id: companyId, owner_id: 2, stage: 'negotiation', deal_value: 10000, win_percentage: 60,
        expected_close_date: '2027-06-01', project_start_date: '2027-07-01', project_end_date: '2027-12-01',
      });
      await rest('/opportunity_propositions', 'POST', { opportunity_id: o.id, proposition_id: prop.id });
      oppIds.push(o.id);
      return o.id;
    };
    const lostOpp = await makeOpp('ZZ Types Lost');
    const reviewOpp = await makeOpp('ZZ Types Review');
    const switchOpp = await makeOpp('ZZ Types Switch');
    const uiOpp = await makeOpp('ZZ Types UI');

    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addCookies([{ name: 'crm_user_id', value: '1', url: BASE }]); // Sophie acts
    const page = await context.newPage();
    report.watch(page);
    const dialog = () => page.getByRole('dialog');
    const stageOf = async (id) => (await rest(`/opportunities?id=eq.${id}&select=stage`))[0].stage;
    const moveTo = async (id, label) => {
      // Leaving Won with a running project start asks to confirm first (spec/11 rule 5), after the closing details.
      const leaving = (await rest(`/processes?opportunity_id=eq.${id}&type=eq.project_start&status=eq.running&select=id`)).length > 0 && label !== 'Won';
      await page.goto(`${BASE}/opportunities/${id}`, { waitUntil: 'networkidle' });
      await page.getByRole('combobox', { name: 'Stage' }).click();
      await page.getByRole('option', { name: label, exact: true }).click();
      if (label === 'Won' || label === 'Lost') {
        await dialog().waitFor();
        await dialog().getByRole('combobox', { name: 'Closing reason' }).click();
        await page.getByRole('option', { name: 'Other', exact: true }).click();
        await dialog().getByLabel('Closing note').fill('ZZ test');
        await dialog().getByRole('button', { name: `Move to ${label}` }).click();
        if (!leaving) await dialog().waitFor({ state: 'detached' });
      }
      if (leaving) await dialog().getByRole('button', { name: 'Move', exact: true }).click();
      const want = label.toLowerCase();
      for (let i = 0; i < 60 && (await stageOf(id)) !== want; i++) await page.waitForTimeout(150);
      assert((await stageOf(id)) === want, `stage did not become ${want}`);
    };
    const processesOf = (id, type) => rest(`/processes?opportunity_id=eq.${id}${type ? `&type=eq.${type}` : ''}&select=*&order=id.asc`);
    const tasksOf = (processId) => rest(`/process_tasks?process_id=eq.${processId}&select=*&order=id.asc`);

    let follow;
    await step('losing an opportunity starts a lost deal follow-up with its four tasks', async () => {
      await moveTo(lostOpp, 'Lost');
      const ps = await processesOf(lostOpp);
      assert(ps.length === 1, `expected 1 process, got ${ps.length}`);
      follow = ps[0];
      assert(follow.type === 'lost_deal_followup' && follow.status === 'running' && follow.stage === 'debrief' && follow.owner_id === 2, 'wrong start state');
      assert(follow.new_customer === false, 'the follow-up is not a new customer process');
      const tasks = await tasksOf(follow.id);
      assert(tasks.length === 4 && tasks.every((t) => t.mandatory && t.status === 'open' && t.assignee_id === 2 && !t.independent_review), 'wrong tasks');
      const t = today();
      assert(tasks.map((x) => x.stage).join() === 'debrief,debrief,stay_in_touch,stay_in_touch', 'wrong stages');
      assert(tasks[0].due_date === addDays(t, 3) && tasks[1].due_date === addDays(t, 7) && tasks[3].due_date === addDays(t, 14), 'due dates are not counted from the loss');
      const e = await rest(`/timeline_entries?opportunity_id=eq.${lostOpp}&entry_type=eq.process_started&select=detail,process_id`);
      assert(e.length === 1 && e[0].process_id === follow.id && e[0].detail === 'Lost deal follow-up started: 4 tasks', 'no started entry');
    });

    await step('a lost opportunity starts no project start', async () => {
      assert((await processesOf(lostOpp, 'project_start')).length === 0, 'a project start was started by a loss');
    });

    await step('the process page shows the stages of its own type', async () => {
      await page.goto(`${BASE}/processes/${follow.id}`, { waitUntil: 'networkidle' });
      await page.getByText('Lost deal follow-up', { exact: true }).first().waitFor();
      const column = page.getByRole('navigation', { name: /steps/i });
      await column.getByRole('heading', { name: /^Debrief/ }).waitFor();
      await column.getByRole('heading', { name: /^Stay in touch/ }).waitFor();
      assert((await column.getByRole('heading', { name: /^Kickoff/ }).count()) === 0, 'a project start stage is shown');
    });

    await step('closing both debrief tasks completes the stage by itself', async () => {
      const tasks = await tasksOf(follow.id);
      for (const t of tasks.slice(0, 2)) {
        await page.goto(`${BASE}/processes/${follow.id}?task=${t.id}`, { waitUntil: 'networkidle' });
        await page.getByRole('button', { name: 'Done', exact: true }).click();
        for (let i = 0; i < 60 && (await tasksOf(follow.id)).find((x) => x.id === t.id).status !== 'done'; i++) await page.waitForTimeout(150);
      }
      for (let i = 0; i < 60 && (await processesOf(lostOpp))[0].stage !== 'stay_in_touch'; i++) await page.waitForTimeout(150);
      assert((await processesOf(lostOpp))[0].stage === 'stay_in_touch', 'the stage did not complete');
    });

    await step('leaving Lost cancels the follow-up, with the reason of the stage', async () => {
      await moveTo(lostOpp, 'Qualified');
      const [cancelled] = await processesOf(lostOpp);
      assert(cancelled.status === 'cancelled' && cancelled.cancel_reason === 'Opportunity no longer lost', `not cancelled correctly: ${cancelled.status} ${cancelled.cancel_reason}`);
      const e = await rest(`/timeline_entries?opportunity_id=eq.${lostOpp}&entry_type=eq.process_cancelled&select=detail`);
      assert(e.length === 1 && e[0].detail === 'Lost deal follow-up cancelled. Reason: Opportunity no longer lost', 'wrong cancel entry');
    });

    await step('a proposal review is started by hand, with the review assigned to someone else', async () => {
      await rpc('start_manual_process', { p_opportunity_id: reviewOpp, p_type: 'proposal_review', p_start: reviewPlan(2, 1), p_actor: 2 });
      const [review] = await processesOf(reviewOpp);
      assert(review.type === 'proposal_review' && review.stage === 'prepare' && review.owner_id === 2 && review.status === 'running', 'wrong start state');
      const tasks = await tasksOf(review.id);
      assert(tasks.length === 5, `expected 5 tasks, got ${tasks.length}`);
      const rv = tasks.find((t) => t.template_key === 'review_proposal');
      assert(rv.assignee_id === 1 && rv.independent_review === true && rv.stage === 'review', 'the review is not assigned to the reviewer');
      assert(tasks.filter((t) => t.assignee_id === 2).length === 4, 'the other tasks belong to the owner');
    });

    await step('only one proposal review runs at once', async () => {
      await rejects(rpc('start_manual_process', { p_opportunity_id: reviewOpp, p_type: 'proposal_review', p_start: reviewPlan(2, 1), p_actor: 2 }), 'process_running');
    });

    await step('a manual start is refused for another type and for an archived opportunity', async () => {
      await rejects(rpc('start_manual_process', { p_opportunity_id: reviewOpp, p_type: 'project_start', p_start: reviewPlan(2, 1), p_actor: 2 }), 'invalid');
      await rest(`/opportunities?id=eq.${switchOpp}`, 'PATCH', { archived: true });
      await rejects(rpc('start_manual_process', { p_opportunity_id: switchOpp, p_type: 'proposal_review', p_start: reviewPlan(2, 1), p_actor: 2 }), 'opportunity_not_open');
      await rest(`/opportunities?id=eq.${switchOpp}`, 'PATCH', { archived: false });
    });

    await step('the database refuses the owner as the one who does the review', async () => {
      await rejects(rpc('start_manual_process', { p_opportunity_id: switchOpp, p_type: 'proposal_review', p_start: reviewPlan(2, 2), p_actor: 2 }), 'review_by_owner');
      assert((await processesOf(switchOpp)).length === 0, 'a refused start left a process behind');
      const [review] = await processesOf(reviewOpp);
      const rv = (await tasksOf(review.id)).find((t) => t.template_key === 'review_proposal');
      await rejects(rest(`/process_tasks?id=eq.${rv.id}`, 'PATCH', { assignee_id: 2 }), 'review_by_owner');
      await rejects(rest(`/processes?id=eq.${review.id}`, 'PATCH', { owner_id: 1 }), 'review_by_owner');
      await rest(`/process_tasks?id=eq.${rv.id}`, 'PATCH', { assignee_id: 3 });
      await rest(`/processes?id=eq.${review.id}`, 'PATCH', { owner_id: 1 });
      await rejects(rest(`/process_tasks?id=eq.${rv.id}`, 'PATCH', { assignee_id: 1 }), 'review_by_owner');
    });

    await step('the page of a proposal review shows its own stages', async () => {
      const [review] = await processesOf(reviewOpp);
      await page.goto(`${BASE}/processes/${review.id}`, { waitUntil: 'networkidle' });
      await page.getByText('Proposal review', { exact: true }).first().waitFor();
      const column = page.getByRole('navigation', { name: /steps/i });
      for (const name of [/^Prepare/, /^Review/, /^Send/]) await column.getByRole('heading', { name }).waitFor();
      assert((await column.getByRole('heading', { name: /^Kickoff/ }).count()) === 0, 'a project start stage is shown');
    });

    await step('winning leaves a running proposal review alone, and starts a project start', async () => {
      await moveTo(reviewOpp, 'Won');
      const ps = await processesOf(reviewOpp);
      assert(ps.length === 2, `expected 2 processes, got ${ps.length}`);
      assert(ps.find((p) => p.type === 'proposal_review').status === 'running', 'the proposal review was touched by the win');
      assert(ps.find((p) => p.type === 'project_start').status === 'running', 'no project start');
      // The company has had a follow-up and has a running proposal review, but no project start: still a new customer.
      assert(ps.find((p) => p.type === 'project_start').new_customer === true, 'other process types made the company an existing client');
    });

    await step('going from Won to Lost cancels the project start and starts the follow-up, not touching the review', async () => {
      await moveTo(reviewOpp, 'Lost');
      const ps = await processesOf(reviewOpp);
      const by = (type) => ps.filter((p) => p.type === type);
      assert(by('project_start')[0].status === 'cancelled' && by('project_start')[0].cancel_reason === 'Opportunity no longer won', 'the project start was not cancelled');
      assert(by('lost_deal_followup').length === 1 && by('lost_deal_followup')[0].status === 'running', 'the follow-up did not start');
      assert(by('proposal_review')[0].status === 'running', 'the proposal review was touched');
    });

    await step('going from Lost to Won cancels the follow-up and starts a project start', async () => {
      await moveTo(reviewOpp, 'Won');
      const ps = await processesOf(reviewOpp);
      assert(ps.find((p) => p.type === 'lost_deal_followup').status === 'cancelled', 'the follow-up kept running');
      assert(ps.filter((p) => p.type === 'project_start' && p.status === 'running').length === 1, 'no new project start');
    });

    await step('Start process on the opportunity page asks who does the review, and starts a proposal review', async () => {
      await page.goto(`${BASE}/opportunities/${uiOpp}`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Start process' }).click();
      await dialog().waitFor();
      const start = dialog().getByRole('button', { name: 'Start', exact: true });
      assert(await start.isDisabled(), 'Start should wait for a reviewer');
      await dialog().getByRole('combobox', { name: 'Who does the review?' }).click();
      assert((await page.getByRole('option', { name: 'Sophie de Vries' }).count()) === 0, 'the owner is offered as reviewer');
      await page.getByRole('option', { name: 'Daan Jansen' }).click();
      await start.click();
      await dialog().waitFor({ state: 'detached' });
      const [review] = await processesOf(uiOpp);
      assert(review && review.type === 'proposal_review' && review.owner_id === 1, 'no proposal review owned by the user who started it');
      const rv = (await tasksOf(review.id)).find((t) => t.template_key === 'review_proposal');
      assert(rv.assignee_id === 2, 'the review is not assigned to the chosen person');
    });

    await step('the Processes card lists it with its type, and no start is offered while it runs', async () => {
      await page.getByRole('link', { name: 'Proposal review', exact: true }).first().waitFor();
      assert((await page.getByRole('button', { name: 'Start process' }).count()) === 0, 'Start process is still offered');
    });

    await step('Start process is not offered on a won opportunity', async () => {
      await page.goto(`${BASE}/opportunities/${reviewOpp}`, { waitUntil: 'networkidle' });
      assert((await page.getByRole('button', { name: 'Start process' }).count()) === 0, 'Start process on a won opportunity');
    });

    await step('the overview has a Type column and filter, and counts running processes per type', async () => {
      await page.goto(`${BASE}/processes?owner=all`, { waitUntil: 'networkidle' });
      await page.getByRole('columnheader', { name: /^Type/ }).waitFor();
      const summary = await page.getByText(/running \(/).first().textContent();
      assert(/Proposal review/.test(summary), `no count per type in the summary: ${summary}`);
      await page.goto(`${BASE}/processes?owner=all&type=proposal_review`, { waitUntil: 'networkidle' });
      await page.getByRole('link', { name: 'ZZ Types UI' }).waitFor();
      assert((await page.getByRole('cell', { name: 'Project start', exact: true }).count()) === 0, 'a project start passed the type filter');
      assert((await page.getByRole('combobox', { name: 'Type' }).textContent()).includes('Proposal review'), 'the type filter does not show its choice');
    });

    await step('My tasks shows the type of a task', async () => {
      await page.goto(`${BASE}/tasks?user=2`, { waitUntil: 'networkidle' });
      await page.getByText('Proposal review, Review', { exact: true }).first().waitFor();
    });

    await step('the Process models area has a card per type, drawn from the templates', async () => {
      await page.goto(`${BASE}/processes`, { waitUntil: 'networkidle' });
      await page.getByRole('navigation', { name: 'Process areas' }).getByRole('link', { name: 'Process models' }).click();
      await page.waitForURL(/\/processes\/models$/);
      await page.getByRole('heading', { name: 'Process models', level: 1 }).waitFor();
      for (const name of ['Project start', 'Proposal review', 'Lost deal follow-up']) {
        await page.getByRole('list', { name: `Stages and tasks of ${name}` }).waitFor();
      }
      const proposal = page.getByRole('list', { name: 'Stages and tasks of Proposal review' });
      for (const stage of ['Prepare', 'Review', 'Send']) await proposal.getByRole('heading', { name: stage }).waitFor();
      await proposal.getByText('Review the proposal').waitFor();
      await proposal.getByText('Independent review').waitFor();
      await proposal.getByText('Due 7 days after the start').waitFor();
      await page.getByText('Due 1 day after the win').first().waitFor();
      await page.getByText('Started by hand from the opportunity page').waitFor();
      await page.getByText(/Starts by itself when an opportunity is lost/).waitFor();
      assert((await page.getByRole('button', { name: /Done|Skip|Start/ }).count()) === 0, 'the models area is read-only');
    });

    await step('a type with running processes links to them', async () => {
      const link = page.getByRole('link', { name: 'Show running processes' }).first();
      await link.waitFor();
      await link.click();
      await page.waitForURL(/\/processes\?owner=all&type=/);
    });

    await step('the process page has a map of its stages with the status of every task', async () => {
      const [review] = await processesOf(uiOpp);
      await page.goto(`${BASE}/processes/${review.id}`, { waitUntil: 'networkidle' });
      const map = page.getByRole('list', { name: 'Process map' });
      await map.waitFor();
      for (const stage of ['Prepare', 'Review', 'Send']) await map.getByRole('heading', { name: stage }).waitFor();
      await map.getByText('Current stage').waitFor();
      await map.getByText('Independent review').waitFor();
      assert((await map.getByRole('link').count()) === 5, 'every task of the map should link to its step');
      await map.getByRole('link', { name: 'Open task: Write the proposal' }).click();
      await page.waitForURL(/\?task=\d+/);
    });
  } catch (e) {
    report.fail('setup or crash', e.message);
  } finally {
    await browser.close();
    try {
      for (const id of oppIds) {
        await deleteProcessesOf(id);
        await rest(`/timeline_entries?opportunity_id=eq.${id}`, 'DELETE');
        await rest(`/opportunity_propositions?opportunity_id=eq.${id}`, 'DELETE');
        await rest(`/opportunities?id=eq.${id}`, 'DELETE');
      }
      if (companyId) {
        await rest(`/timeline_entries?company_id=eq.${companyId}`, 'DELETE');
        await rest(`/companies?id=eq.${companyId}`, 'DELETE');
      }
      const left = await rest('/companies?name=eq.ZZ%20Types%20Co&select=id');
      report.info('cleanup done, scratch companies left: ' + left.length);
    } catch (e) {
      report.fail('cleanup', e.message);
    }
    report.finish();
  }
});

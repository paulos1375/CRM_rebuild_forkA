// End-to-end test of the process core (spec/08): a win starts a project start process in the
// same transaction, leaving Won cancels it, the stored functions guard their state, and the daily
// overdue check escalates once per task.
//
// It needs the dev server running with a cron secret, and the Supabase variables in .env.local.
// It creates its own scratch company and opportunities (ZZ) and removes them at the end.
//
//   CRON_SECRET=e2e-secret npm run dev
//   set -a; . ./.env.local; set +a; CRON_SECRET=e2e-secret \
//     node .claude/skills/playwright-skill/run.js scripts/e2e-processes.js
//
// Without CRON_SECRET the steps for the cron route are skipped. BROWSER=webkit runs it in Safari's engine.
const { engine, BASE, rest, deleteProcessesOf, assert, createReport, run } = require('./lib/e2e-helpers');

const report = createReport('e2e-processes');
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
  const browser = await engine.launch({ headless: true });
  try {
    const [company] = await rest('/companies', 'POST', { name: 'ZZ Process Co', owner_id: 1, relationship: 'prospect' });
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
    const first = await makeOpp('ZZ Process One');
    const second = await makeOpp('ZZ Process Two');

    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    report.watch(page);
    const dialog = () => page.getByRole('dialog');
    const stageOf = async (id) => (await rest(`/opportunities?id=eq.${id}&select=stage`))[0].stage;
    const moveTo = async (id, label) => {
      await page.goto(`${BASE}/opportunities/${id}`, { waitUntil: 'networkidle' });
      await page.getByRole('combobox', { name: 'Stage' }).click();
      await page.getByRole('option', { name: label, exact: true }).click();
      if (label === 'Won' || label === 'Lost') {
        await dialog().waitFor();
        await dialog().getByRole('combobox', { name: 'Closing reason' }).click();
        await page.getByRole('option', { name: 'Other', exact: true }).click();
        await dialog().getByLabel('Closing note').fill('ZZ test');
        await dialog().getByRole('button', { name: `Move to ${label}` }).click();
        await dialog().waitFor({ state: 'detached' });
      }
      // Leaving Won with a running process asks first (spec/11 rule 5).
      const leaving = (await stageOf(id)) === 'won' && label !== 'Won';
      if (leaving) await dialog().getByRole('button', { name: 'Move', exact: true }).click();
      const want = label.toLowerCase();
      for (let i = 0; i < 60 && (await stageOf(id)) !== want; i++) await page.waitForTimeout(150);
      assert((await stageOf(id)) === want, `stage did not become ${want}`);
    };
    const processesOf = (id) => rest(`/processes?opportunity_id=eq.${id}&select=*&order=id.asc`);
    const tasksOf = (processId) => rest(`/process_tasks?process_id=eq.${processId}&select=*&order=id.asc`);
    const entriesOf = (id, type) => rest(`/timeline_entries?opportunity_id=eq.${id}&entry_type=eq.${type}&select=detail,process_id,actor_id`);

    let p1;
    await step('winning starts a process with all nine tasks for a new customer', async () => {
      assert((await processesOf(first)).length === 0, 'a process existed before the win');
      await moveTo(first, 'Won');
      const ps = await processesOf(first);
      assert(ps.length === 1, `expected 1 process, got ${ps.length}`);
      p1 = ps[0];
      assert(p1.status === 'running' && p1.stage === 'kickoff' && p1.type === 'project_start', 'wrong start state');
      assert(p1.new_customer === true && p1.owner_id === 2 && p1.template_version === 1, 'wrong flags, owner or version');
      const tasks = await tasksOf(p1.id);
      assert(tasks.length === 9, `expected 9 tasks, got ${tasks.length}`);
      assert(tasks.every((t) => t.status === 'open' && t.mandatory && t.assignee_id === 2), 'tasks not open, mandatory and assigned to the owner');
      const t = today();
      const announce = tasks.find((x) => x.title === 'Announce the win internally');
      const handover = tasks.find((x) => x.title === 'Hand over to the delivery lead');
      assert(announce.due_date === addDays(t, 1) && handover.due_date === addDays(t, 15), 'due dates are not counted from the win');
      assert(tasks.filter((x) => x.stage === 'kickoff').length === 3, 'kickoff should have 3 tasks');
    });

    await step('the start is on the timeline of the opportunity, linked to the process', async () => {
      const e = await entriesOf(first, 'process_started');
      assert(e.length === 1 && e[0].process_id === p1.id && e[0].actor_id, 'no process_started entry with actor and process');
      assert(e[0].detail.includes('new customer'), 'entry does not mention the new customer tasks');
    });

    await step('a second win of the same company starts a process without the new customer task', async () => {
      await moveTo(second, 'Won');
      const [p2] = await processesOf(second);
      assert(p2 && p2.new_customer === false, 'second process should not be for a new customer');
      const tasks = await tasksOf(p2.id);
      assert(tasks.length === 8 && !tasks.some((t) => t.title === 'Register the customer for invoicing'), 'new customer task not left out');
    });

    await step('leaving Won cancels the running process and keeps its tasks', async () => {
      await moveTo(first, 'Qualified');
      const [cancelled] = await processesOf(first);
      assert(cancelled.status === 'cancelled' && cancelled.ended_at && cancelled.cancel_reason === 'Opportunity no longer won', 'not cancelled correctly');
      assert((await tasksOf(cancelled.id)).length === 9, 'tasks were removed');
      const e = await entriesOf(first, 'process_cancelled');
      assert(e.length === 1 && e[0].process_id === cancelled.id && e[0].detail.includes('Opportunity no longer won'), 'no cancel entry');
    });

    await step('winning again starts a new process, the cancelled one is kept', async () => {
      await moveTo(first, 'Won');
      const ps = await processesOf(first);
      assert(ps.length === 2 && ps[0].status === 'cancelled' && ps[1].status === 'running', 'expected a cancelled and a running process');
      assert(ps[1].new_customer === false, 'the other running process of the company should make it an existing client');
    });

    await step('a stage change that fails stores no process (one transaction)', async () => {
      const before = (await rest('/processes?select=id')).length;
      await rejects(
        rpc('apply_opportunity_stage_change', {
          p_opportunity_id: second, p_fields: { stage: 'won' }, p_actor: 1,
          p_start: { owner_id: 2, new_customer: false, template_version: 1, tasks: [], entry: { entry_type: 'process_started', detail: 'x' } },
        }),
        'processes_one_running_idx',
      );
      assert((await rest('/processes?select=id')).length === before, 'a process was stored although the change failed');
    });

    // The functions below are called straight on the database, to check their guards.
    const running = (await processesOf(first)).find((p) => p.status === 'running');
    const tasks = await tasksOf(running.id);
    const kick = tasks.filter((t) => t.stage === 'kickoff');

    await step('close_process_task: done once, then refused', async () => {
      await rpc('close_process_task', { p_task_id: kick[0].id, p_status: 'done', p_note: 'sent', p_actor: 1, p_entries: [{ entry_type: 'task_done', detail: 'Task done' }] });
      const [t] = await rest(`/process_tasks?id=eq.${kick[0].id}&select=status,closing_note,closed_by,closed_at`);
      assert(t.status === 'done' && t.closing_note === 'sent' && t.closed_by === 1 && t.closed_at, 'task not closed correctly');
      await rejects(rpc('close_process_task', { p_task_id: kick[0].id, p_status: 'done', p_note: null, p_actor: 1 }), 'task_not_open');
    });

    await step('complete_process_stage: refused while a mandatory task is open, then moves on', async () => {
      await rejects(rpc('complete_process_stage', { p_process_id: running.id, p_from: 'kickoff', p_next: 'scheduling', p_actor: 1 }), 'mandatory_open');
      for (const t of kick.slice(1)) await rpc('close_process_task', { p_task_id: t.id, p_status: 'skipped', p_note: 'n/a', p_actor: 1, p_entries: [{ entry_type: 'task_skipped', detail: 'skipped' }] });
      await rejects(rpc('complete_process_stage', { p_process_id: running.id, p_from: 'start', p_next: null, p_actor: 1 }), 'stage_changed');
      await rpc('complete_process_stage', { p_process_id: running.id, p_from: 'kickoff', p_next: 'scheduling', p_actor: 1, p_entries: [{ entry_type: 'process_stage_completed', detail: 'Stage completed: Kickoff' }] });
      assert((await processesOf(first)).find((p) => p.id === running.id).stage === 'scheduling', 'stage not advanced');
    });

    await step('add_process_task and update_process_task', async () => {
      const id = await rpc('add_process_task', { p_process_id: running.id, p_stage: 'start', p_title: 'ZZ extra', p_description: null, p_assignee: 1, p_due_date: addDays(today(), 3), p_actor: 1, p_entries: [{ entry_type: 'task_added', detail: 'added' }] });
      const [t] = await rest(`/process_tasks?id=eq.${id}&select=mandatory,status,template_key`);
      assert(t.mandatory === false && t.status === 'open' && t.template_key === null, 'added task should be optional and open');
      await rpc('update_process_task', { p_task_id: id, p_fields: { assignee_id: 2, due_date: addDays(today(), 9) }, p_actor: 1, p_entries: [] });
      const [u] = await rest(`/process_tasks?id=eq.${id}&select=assignee_id,due_date`);
      assert(u.assignee_id === 2 && u.due_date === addDays(today(), 9), 'task not updated');
    });

    await step('finishing the last stage completes the process; a completed process is read-only', async () => {
      for (const t of tasks.filter((x) => x.stage !== 'kickoff')) await rpc('close_process_task', { p_task_id: t.id, p_status: 'done', p_note: null, p_actor: 1 });
      await rpc('complete_process_stage', { p_process_id: running.id, p_from: 'scheduling', p_next: 'start', p_actor: 1 });
      await rpc('complete_process_stage', { p_process_id: running.id, p_from: 'start', p_next: null, p_actor: 1, p_entries: [{ entry_type: 'process_completed', detail: 'done' }] });
      const p = (await processesOf(first)).find((x) => x.id === running.id);
      assert(p.status === 'completed' && p.ended_at, 'process not completed');
      await rejects(rpc('cancel_process', { p_process_id: running.id, p_reason: 'no', p_actor: 1 }), 'process_not_running');
      await rejects(rpc('add_process_task', { p_process_id: running.id, p_stage: 'start', p_title: 'late', p_description: null, p_assignee: 1, p_due_date: today(), p_actor: 1 }), 'process_not_running');
    });

    await step('escalate_tasks flags the process once per task', async () => {
      const [p2] = await processesOf(second);
      const [open] = await tasksOf(p2.id);
      await rest(`/process_tasks?id=eq.${open.id}`, 'PATCH', { due_date: addDays(today(), -10) });
      const items = [{ task_id: open.id, detail: 'Process escalated: ZZ' }];
      assert((await rpc('escalate_tasks', { p_items: items })) === 1, 'first call should escalate one task');
      assert((await rpc('escalate_tasks', { p_items: items })) === 0, 'second call should escalate nothing');
      assert((await processesOf(second))[0].escalated === true, 'process not flagged');
      assert((await entriesOf(second, 'process_escalated')).length === 1, 'entry not written exactly once');
    });

    await step('the cron route refuses requests without the secret', async () => {
      const bare = await fetch(`${BASE}/api/cron/check-overdue`);
      assert(bare.status === 401, `expected 401, got ${bare.status}`);
      const wrong = await fetch(`${BASE}/api/cron/check-overdue`, { headers: { Authorization: 'Bearer wrong' } });
      assert(wrong.status === 401, `expected 401 for a wrong secret, got ${wrong.status}`);
    });

    if (!SECRET) {
      report.skip('the cron route escalates overdue mandatory tasks (set CRON_SECRET)');
    } else {
      await step('the cron route escalates overdue mandatory tasks, once', async () => {
        const [p2] = await processesOf(second);
        const [, other] = await tasksOf(p2.id);
        await rest(`/process_tasks?id=eq.${other.id}`, 'PATCH', { due_date: addDays(today(), -4) });
        const res = await fetch(`${BASE}/api/cron/check-overdue`, { headers: { Authorization: `Bearer ${SECRET}` } });
        assert(res.status === 200, `expected 200, got ${res.status}`);
        const body = await res.json();
        assert(body.escalated >= 1, `expected at least 1 escalated, got ${body.escalated}`);
        const [t] = await rest(`/process_tasks?id=eq.${other.id}&select=escalated_at`);
        assert(t.escalated_at, 'task not marked escalated');
        const count = (await entriesOf(second, 'process_escalated')).length;
        assert(count === 2, `expected 2 escalation entries, got ${count}`);
        await fetch(`${BASE}/api/cron/check-overdue`, { headers: { Authorization: `Bearer ${SECRET}` } });
        assert((await entriesOf(second, 'process_escalated')).length === 2, 'the second run wrote more entries');
      });
    }
  } catch (e) {
    report.fail('setup or crash', e.message);
  } finally {
    await browser.close();
    try {
      for (const id of oppIds) {
        await deleteProcessesOf(id); // the processes and the project of a win
        await rest(`/timeline_entries?opportunity_id=eq.${id}`, 'DELETE');
        await rest(`/opportunity_propositions?opportunity_id=eq.${id}`, 'DELETE');
        await rest(`/opportunities?id=eq.${id}`, 'DELETE');
      }
      if (companyId) {
        await rest(`/timeline_entries?company_id=eq.${companyId}`, 'DELETE');
        await rest(`/companies?id=eq.${companyId}`, 'DELETE');
      }
      const left = await rest('/companies?name=eq.ZZ%20Process%20Co&select=id');
      report.info('cleanup done, scratch companies left: ' + left.length);
    } catch (e) {
      report.fail('cleanup', e.message);
    }
    report.finish();
  }
});

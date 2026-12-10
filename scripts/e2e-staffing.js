// End-to-end test of staffing (spec/11 rules 7 to 9): role needs on a project (add, edit, remove), the
// pick list with booked FTE, the over-allocation warning, the timeline entries, a suspended project
// being read-only, and the guards of the database functions.
//
// It needs the dev server running and the Supabase variables in .env.local. It creates its own scratch
// items, employees and projects (ZZ), and removes everything at the end.
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-staffing.js
//
// BROWSER=webkit runs it in Safari's engine. Each run adds a few error lines to the Supabase logs,
// because it checks the guards of the database on purpose.
const { engine, BASE, rest, deleteProcessesOf, deleteProjects, assert, createReport, run } = require('./lib/e2e-helpers');

const report = createReport('e2e-staffing');
const { step } = report;
// FTE shares come back as decimals; compare them in tenths.
const tenths = (fte) => Math.round(Number(fte) * 10);
const rpc = (name, body) => rest(`/rpc/${name}`, 'POST', body);

run(async () => {
  let skillId, techId, companyId, oppId;
  const employeeIds = [];
  const browser = await engine.launch({ headless: true });
  try {
    const [skill] = await rest('/items', 'POST', { name: 'ZZ Skill A', kind: 'skill' });
    const [tech] = await rest('/items', 'POST', { name: 'ZZ Tech A', kind: 'technology' });
    skillId = skill.id;
    techId = tech.id;
    const [anna] = await rest('/employees', 'POST', { name: 'ZZ Anna' });
    const [ben] = await rest('/employees', 'POST', { name: 'ZZ Ben' });
    employeeIds.push(anna.id, ben.id);
    await rest('/employee_levels', 'POST', [
      { employee_id: anna.id, item_id: skillId, level: 3 },
      { employee_id: anna.id, item_id: techId, level: 2 },
      { employee_id: ben.id, item_id: skillId, level: 1 },
    ]);
    const [project] = await rest('/projects', 'POST', { name: 'ZZ Staffing One', kind: 'internal', lead_id: 1, start_date: '2027-03-01', end_date: '2027-06-30' });
    const [other] = await rest('/projects', 'POST', { name: 'ZZ Staffing Two', kind: 'internal', lead_id: 1, start_date: '2027-05-01', end_date: '2027-08-31' });

    const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
    report.watch(page);
    const errors = [];
    page.on('pageerror', (e) => {
      if (String(e.stack || '').includes('flushComponentPerformance')) return;
      if (/Load failed|__nextjs_original-stack-frames/.test(String(e))) return;
      errors.push(String(e).slice(0, 160));
    });
    const dialog = () => page.getByRole('dialog');
    const needsOf = (id) => rest(`/role_needs?project_id=eq.${id}&select=id,fte,employee_id,items:role_need_items(item_id,minimum)&order=id.asc`);
    const entries = (id) => rest(`/timeline_entries?project_id=eq.${id}&select=entry_type,detail&order=id.asc`);
    const until = async (read, ok, msg) => {
      for (let i = 0; i < 60; i++) { const v = await read(); if (ok(v)) return v; await page.waitForTimeout(150); }
      throw new Error(msg);
    };
    const open = () => page.goto(`${BASE}/projects/${project.id}`, { waitUntil: 'networkidle' });

    await step('an empty project says there are no roles yet, with an Add role button', async () => {
      await open();
      await page.getByText('Roles needed', { exact: true }).waitFor();
      await page.getByText('No roles yet.').waitFor();
      await page.getByRole('button', { name: 'Add role' }).waitFor();
    });

    await step('adding a role needs a skill, then saves it with its level and FTE', async () => {
      await page.getByRole('button', { name: 'Add role' }).click();
      await dialog().getByRole('button', { name: 'Save' }).click();
      await dialog().getByRole('alert').waitFor();
      assert((await needsOf(project.id)).length === 0, 'a role without skills was saved');
      await dialog().getByRole('combobox', { name: 'Share of an FTE' }).click();
      await page.getByRole('option', { name: '0.6', exact: true }).click();
      await dialog().getByRole('checkbox', { name: 'ZZ Skill A' }).click();
      await dialog().getByRole('combobox', { name: 'Minimum level for ZZ Skill A' }).click();
      await page.getByRole('option', { name: '3 Advanced', exact: true }).click();
      await dialog().getByRole('checkbox', { name: 'ZZ Tech A' }).click();
      await dialog().getByRole('button', { name: 'Save' }).click();
      await dialog().waitFor({ state: 'detached' });
      const [need] = await until(() => needsOf(project.id), (n) => n.length === 1, 'role not saved');
      assert(tenths(need.fte) === 6 && need.employee_id === null, 'fte or employee wrong');
      assert(need.items.length === 2 && need.items.some((i) => i.item_id === skillId && i.minimum === 3) && need.items.some((i) => i.item_id === techId && i.minimum === 1), 'items wrong');
      const e = await entries(project.id);
      assert(e.some((x) => x.entry_type === 'staffing_changed' && x.detail === 'Role need added: ZZ Skill A 3+, ZZ Tech A (0.6 FTE)'), `entries: ${JSON.stringify(e)}`);
      await page.getByText('Not filled').first().waitFor();
    });

    const [need] = await needsOf(project.id);

    await step('the pick list offers only those who qualify, with their booked FTE', async () => {
      await page.getByRole('button', { name: /^Pick: / }).click();
      await dialog().getByText('ZZ Anna').waitFor();
      assert((await dialog().getByText('ZZ Ben').count()) === 0, 'Ben does not qualify but is listed');
      await dialog().getByText('Booked 0.0 FTE').waitFor();
      await dialog().getByRole('button', { name: 'Pick ZZ Anna' }).click();
      await dialog().waitFor({ state: 'detached' });
      const [n] = await until(() => needsOf(project.id), (x) => x[0].employee_id === anna.id, 'employee not saved');
      assert(n.employee_id === anna.id, 'wrong employee');
      assert((await entries(project.id)).some((x) => x.detail === 'Role need "ZZ Skill A 3+, ZZ Tech A" (0.6 FTE): ZZ Anna picked'), 'no pick entry');
      await page.getByText('ZZ Anna').first().waitFor();
    });

    await step('an overlapping booking above 1.0 shows the over-allocation warning, and never blocks', async () => {
      const [need2] = await rest('/role_needs', 'POST', { project_id: other.id, fte: 0.6, employee_id: anna.id });
      await rest('/role_need_items', 'POST', { role_need_id: need2.id, item_id: skillId, minimum: 1 });
      await open();
      await page.getByText('Over-allocated').first().waitFor();
      await page.goto(`${BASE}/projects`, { waitUntil: 'networkidle' });
      await page.getByRole('row').filter({ hasText: 'ZZ Staffing One' }).getByText('Over-allocated').waitFor();
      await page.goto(`${BASE}/projects/${other.id}`, { waitUntil: 'networkidle' });
      await page.getByText('Over-allocated').first().waitFor();
      await rest(`/projects?id=eq.${other.id}`, 'PATCH', { status: 'suspended', status_reason: 'ZZ test' });
      await open();
      assert((await page.getByText('Over-allocated').count()) === 0, 'a suspended project should not count for the load');
    });

    await step('editing a role changes the FTE and logs it', async () => {
      await page.getByRole('button', { name: /^Edit: / }).click();
      await dialog().getByRole('combobox', { name: 'Share of an FTE' }).click();
      await page.getByRole('option', { name: '0.8', exact: true }).click();
      await dialog().getByRole('button', { name: 'Save' }).click();
      await dialog().waitFor({ state: 'detached' });
      const [n] = await until(() => needsOf(project.id), (x) => tenths(x[0].fte) === 8, 'fte not changed');
      assert(n.employee_id === anna.id && n.items.length === 2, 'the employee or items were lost');
      assert((await entries(project.id)).some((x) => x.detail === 'Role need changed: ZZ Skill A 3+, ZZ Tech A (0.8 FTE)'), 'no change entry');
      // Wait for the page to show the new share, or the next dialog opens with the old one.
      await page.getByText('0.8 FTE').first().waitFor();
    });

    await step('raising the minimum above the employee shows "no longer meets the requirements"', async () => {
      await page.getByRole('button', { name: /^Edit: / }).click();
      await dialog().getByRole('combobox', { name: 'Minimum level for ZZ Skill A' }).click();
      await page.getByRole('option', { name: '4 Expert', exact: true }).click();
      await dialog().getByRole('button', { name: 'Save' }).click();
      await dialog().waitFor({ state: 'detached' });
      await page.getByText('no longer meets the requirements').waitFor();
      assert((await needsOf(project.id))[0].employee_id === anna.id, 'the employee should stay');
    });

    await step('the database refuses a pick with a stale expectation and a project that is not active', async () => {
      await rpc('set_role_need_employee', { p_project_id: project.id, p_role_need_id: need.id, p_employee_id: null, p_expected_employee_id: ben.id, p_actor: 1, p_entries: [] }).then(
        () => { throw new Error('a stale pick succeeded'); },
        (e) => assert(String(e.message).includes('role_need_changed'), e.message),
      );
      await rpc('add_role_need', { p_project_id: other.id, p_fte: 0.2, p_items: [{ item_id: skillId, minimum: 1 }], p_actor: 1, p_entries: [] }).then(
        () => { throw new Error('a suspended project accepted a role'); },
        (e) => assert(String(e.message).includes('project_wrong_status'), e.message),
      );
    });

    await step('removing a role asks first, then removes it and logs what it was', async () => {
      await page.getByRole('button', { name: /^Remove: / }).click();
      await dialog().getByRole('button', { name: 'Remove role' }).click();
      await dialog().waitFor({ state: 'detached' });
      await until(() => needsOf(project.id), (x) => x.length === 0, 'role not removed');
      const e = await entries(project.id);
      assert(e.some((x) => x.detail === 'Role need removed: ZZ Skill A 4+, ZZ Tech A (0.8 FTE)'), `no removal entry: ${JSON.stringify(e.map((x) => x.detail))}`);
      await page.getByText('No roles yet.').waitFor();
    });

    await step('a suspended project shows its roles without any buttons', async () => {
      await page.goto(`${BASE}/projects/${other.id}`, { waitUntil: 'networkidle' });
      await page.getByText('ZZ Anna').first().waitFor();
      assert((await page.getByRole('button', { name: 'Add role' }).count()) === 0, 'Add role on a suspended project');
      assert((await page.getByRole('button', { name: /^(Pick|Change): / }).count()) === 0 && (await page.getByRole('button', { name: /^Remove: / }).count()) === 0, 'edit buttons on a suspended project');
    });

    await step('the scheduling tasks can only be completed when the project is ready for them (spec/11 rules 6 to 8)', async () => {
      const [company] = await rest('/companies', 'POST', { name: 'ZZ Staffing Co', website: 'zz-staffing.example', owner_id: 1, relationship: 'prospect' });
      companyId = company.id;
      const [prop] = await rest('/propositions?select=id&active=eq.true&limit=1');
      const [opp] = await rest('/opportunities', 'POST', {
        name: 'ZZ Staffing Deal', company_id: companyId, owner_id: 2, stage: 'negotiation', deal_value: 50000, win_percentage: 60,
        expected_close_date: '2027-06-01', project_start_date: '2027-07-01', project_end_date: '2027-12-01',
      });
      oppId = opp.id;
      await rest('/opportunity_propositions', 'POST', { opportunity_id: oppId, proposition_id: prop.id });
      await page.goto(`${BASE}/opportunities/${oppId}`, { waitUntil: 'networkidle' });
      await page.getByRole('combobox', { name: 'Stage' }).click();
      await page.getByRole('option', { name: 'Won', exact: true }).click();
      await dialog().waitFor();
      await dialog().getByRole('combobox', { name: 'Closing reason' }).click();
      await page.getByRole('option', { name: 'Other', exact: true }).click();
      await dialog().getByLabel('Closing note').fill('ZZ test');
      await dialog().getByRole('button', { name: 'Move to Won' }).click();
      await dialog().waitFor({ state: 'detached' });
      const wonProject = (await until(() => rest(`/projects?opportunity_id=eq.${oppId}&select=id`), (x) => x.length === 1, 'no project'))[0];
      const [proc] = await rest(`/processes?opportunity_id=eq.${oppId}&select=id`);
      // The tasks of the Scheduling stage can only be closed once the process is in that stage.
      await rest(`/processes?id=eq.${proc.id}`, 'PATCH', { stage: 'scheduling' });
      const statusOf = async (title) => (await rest(`/process_tasks?process_id=eq.${proc.id}&title=eq.${encodeURIComponent(title)}&select=status`))[0].status;
      // The scheduling tasks open their own screen (spec/12), where Done waits for the completion rule.
      const openTask = (title) => page.getByRole('button', { name: `Done: ${title}` }).click();
      const doneInScreen = () => dialog().getByRole('button', { name: 'Done', exact: true });
      const finish = async () => {
        await doneInScreen().click();
      };
      await page.goto(`${BASE}/processes/${proc.id}`, { waitUntil: 'networkidle' });

      await openTask('Confirm the agreed delivery dates');
      await dialog().getByLabel('Start date').waitFor();
      await finish();
      await dialog().waitFor({ state: 'detached' });
      await until(() => statusOf('Confirm the agreed delivery dates'), (x) => x === 'done', 'dates task not done');

      await openTask('Define the roles needed');
      await dialog().getByText('Add at least one role to the project first.').waitFor();
      assert(await doneInScreen().isDisabled(), 'Done should wait for a role');
      assert((await statusOf('Define the roles needed')) === 'open', 'the task closed without a role');
      await dialog().getByRole('button', { name: 'Cancel' }).click();
      await dialog().waitFor({ state: 'detached' });
      const [wn] = await rest('/role_needs', 'POST', { project_id: wonProject.id, fte: 0.4 });
      await rest('/role_need_items', 'POST', { role_need_id: wn.id, item_id: skillId, minimum: 1 });
      await openTask('Define the roles needed');
      await dialog().getByText('ZZ Skill A').first().waitFor();
      await finish();
      await dialog().waitFor({ state: 'detached' });
      await until(() => statusOf('Define the roles needed'), (x) => x === 'done', 'roles task not done');

      await openTask('Pick employees for the roles');
      await dialog().getByText('Pick an employee for every role first.').waitFor();
      assert(await doneInScreen().isDisabled(), 'Done should wait for an employee');
      assert((await statusOf('Pick employees for the roles')) === 'open', 'the task closed with an empty role');
      await dialog().getByRole('button', { name: 'Cancel' }).click();
      await dialog().waitFor({ state: 'detached' });
      // The database checks it too, under the project lock, in case a role changed after the page checked.
      const [pickTask] = await rest(`/process_tasks?process_id=eq.${proc.id}&title=eq.${encodeURIComponent('Pick employees for the roles')}&select=id`);
      await rpc('close_process_task', { p_task_id: pickTask.id, p_status: 'done', p_note: null, p_actor: 1, p_entries: [], p_check: 'pick_employees' }).then(
        () => { throw new Error('the database closed the task with an empty role'); },
        (e) => assert(String(e.message).includes('needs_employees'), e.message),
      );
      assert((await statusOf('Pick employees for the roles')) === 'open', 'the task closed');
      await rest(`/role_needs?id=eq.${wn.id}`, 'PATCH', { employee_id: anna.id });
      await openTask('Pick employees for the roles');
      await dialog().getByText('ZZ Anna').first().waitFor();
      await finish();
      await dialog().waitFor({ state: 'detached' });
      await until(() => statusOf('Pick employees for the roles'), (x) => x === 'done', 'pick task not done');
    });

    await step('the Projects list and the employee page show the staffing', async () => {
      await page.goto(`${BASE}/projects`, { waitUntil: 'networkidle' });
      const row = page.getByRole('row').filter({ hasText: 'ZZ Staffing Deal' });
      await row.getByText('1 of 1 filled').waitFor();
      await page.goto(`${BASE}/employees/${anna.id}`, { waitUntil: 'networkidle' });
      await page.getByRole('link', { name: 'ZZ Staffing Deal' }).waitFor();
      await page.getByText('Booked today: 0.0 FTE').waitFor(); // the delivery period starts in 2027
      await page.getByRole('row').filter({ hasText: 'ZZ Staffing Deal' }).getByText('0.4').waitFor();
      await page.goto(`${BASE}/opportunities/${oppId}`, { waitUntil: 'networkidle' });
      await page.getByText('1 of 1 roles filled').waitFor();
    });

    await step('no page errors', async () => {
      assert(errors.length === 0, errors.join(' | '));
    });
  } catch (e) {
    report.fail('setup or crash', e.message);
  } finally {
    await browser.close();
    try {
      const projects = await rest('/projects?name=like.ZZ*&select=id');
      for (const p of projects) {
        const needs = await rest(`/role_needs?project_id=eq.${p.id}&select=id`);
        for (const n of needs) await rest(`/role_need_items?role_need_id=eq.${n.id}`, 'DELETE');
        await rest(`/role_needs?project_id=eq.${p.id}`, 'DELETE');
      }
      if (oppId) await deleteProcessesOf(oppId);
      await deleteProjects('name=like.ZZ*');
      if (oppId) {
        await rest(`/timeline_entries?opportunity_id=eq.${oppId}`, 'DELETE');
        await rest(`/opportunity_propositions?opportunity_id=eq.${oppId}`, 'DELETE');
        await rest(`/opportunities?id=eq.${oppId}`, 'DELETE');
      }
      if (companyId) {
        await rest(`/timeline_entries?company_id=eq.${companyId}`, 'DELETE');
        await rest(`/companies?id=eq.${companyId}`, 'DELETE');
      }
      for (const id of employeeIds) await rest(`/employee_levels?employee_id=eq.${id}`, 'DELETE');
      for (const id of employeeIds) await rest(`/employees?id=eq.${id}`, 'DELETE');
      for (const id of [skillId, techId]) if (id) await rest(`/items?id=eq.${id}`, 'DELETE');
      const left = (await rest('/items?name=like.ZZ*&select=id')).length + (await rest('/employees?name=like.ZZ*&select=id')).length + (await rest('/projects?name=like.ZZ*&select=id')).length;
      report.info('cleanup done, scratch records left: ' + left);
    } catch (e) {
      report.fail('cleanup', e.message);
    }
    report.finish();
  }
});

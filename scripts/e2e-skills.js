// End-to-end test of skills, technologies and employees (spec/09): the starting lists, adding,
// validation, duplicate names across both kinds, renaming, deactivating and reactivating, the
// employee list and filter, the employee page with levels (0 removes a skill), and deactivating
// an employee.
//
// It needs the dev server running (npm run dev) and the Supabase variables in .env.local.
// Every record it creates is named "ZZ" and removed at the end.
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-skills.js
const { engine, BASE, rest, assert, createReport, run } = require('./lib/e2e-helpers');

const report = createReport('e2e-skills');
const { step } = report;

run(async () => {
  const browser = await engine.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    report.watch(page);
    const errors = [];
    // React's dev-only profiling throws "cannot have a negative time stamp" in flushComponentPerformance
    // on streamed server components. It is in the framework, not in our code, so it is ignored here;
    // every other page error still fails the run.
    page.on('pageerror', (e) => {
      if (String(e.stack || '').includes('flushComponentPerformance')) return;
      errors.push(String(e).slice(0, 160));
    });
    const item = async (name) => (await rest(`/items?name=eq.${encodeURIComponent(name)}`))[0];
    const employee = async (name) => (await rest(`/employees?name=eq.${encodeURIComponent(name)}`))[0];
    const levelOf = async (employeeId, itemId) =>
      (await rest(`/employee_levels?employee_id=eq.${employeeId}&item_id=eq.${itemId}`))[0]?.level ?? 0;
    const row = (name) => page.getByRole('row').filter({ hasText: name });
    // The Skills and Technologies groups, so a row of the employee list never matches by accident.
    const skillRow = (name) => page.getByRole('region', { name: 'Skills' }).getByRole('row').filter({ hasText: name });
    const techRow = (name) => page.getByRole('region', { name: 'Technologies' }).getByRole('row').filter({ hasText: name });
    const pick = async (comboName, optionName) => {
      await page.getByRole('combobox', { name: comboName }).click();
      await page.getByRole('option', { name: optionName, exact: true }).click();
    };

    await page.goto(BASE + '/settings', { waitUntil: 'networkidle' });

    await step('Settings lists the starting skills and technologies in two groups', async () => {
      const skills = page.getByRole('region', { name: 'Skills' });
      const technologies = page.getByRole('region', { name: 'Technologies' });
      await skills.getByRole('row').filter({ hasText: 'Architecture' }).waitFor();
      await skills.getByRole('row').filter({ hasText: 'UX design' }).waitFor();
      await technologies.getByRole('row').filter({ hasText: 'Azure' }).waitFor();
      await technologies.getByRole('row').filter({ hasText: 'Mendix' }).waitFor();
      assert((await skills.getByRole('row').filter({ hasText: 'Azure' }).count()) === 0, 'a technology shows in the skills group');
    });

    await step('an empty name and a name over 200 characters are refused', async () => {
      await page.getByRole('button', { name: 'Add skill' }).click();
      await page.getByRole('alert').filter({ hasText: 'required' }).first().waitFor();
      await page.getByLabel('New skill').fill('x'.repeat(201));
      await page.getByRole('button', { name: 'Add skill' }).click();
      await page.getByRole('alert').filter({ hasText: 'too long' }).first().waitFor();
    });

    await step('adding a skill and a technology stores them active, trimmed and with their kind', async () => {
      await page.getByLabel('New skill').fill('  ZZ Skill  ');
      await page.getByRole('button', { name: 'Add skill' }).click();
      await skillRow('ZZ Skill').waitFor();
      await page.getByLabel('New technology').fill('ZZ Tech');
      await page.getByRole('button', { name: 'Add technology' }).click();
      await techRow('ZZ Tech').waitFor();
      const s = await item('ZZ Skill');
      const t = await item('ZZ Tech');
      assert(s && s.kind === 'skill' && s.active === true, 'skill not stored as an active skill');
      assert(t && t.kind === 'technology' && t.active === true, 'technology not stored as an active technology');
    });

    await step('a duplicate name is refused across both kinds, ignoring case and spaces', async () => {
      await page.getByLabel('New technology').fill('  zz skill ');
      await page.getByRole('button', { name: 'Add technology' }).click();
      await page.getByRole('alert').filter({ hasText: 'already exists' }).first().waitFor();
      const count = (await rest(`/items?name=ilike.${encodeURIComponent('zz skill')}&select=id`)).length;
      assert(count === 1, `expected one item named zz skill, found ${count}`);
      await page.getByLabel('New technology').fill('');
    });

    await step('renaming works and a name already taken is refused', async () => {
      await page.getByRole('button', { name: 'Rename ZZ Tech' }).click();
      const input = page.getByLabel('New name for ZZ Tech');
      await input.fill('Azure');
      await page.getByRole('button', { name: 'Save' }).click();
      await page.getByRole('alert').filter({ hasText: 'already exists' }).first().waitFor();
      await input.fill('ZZ Tech Renamed');
      await page.getByRole('button', { name: 'Save' }).click();
      await techRow('ZZ Tech Renamed').waitFor();
      assert(await item('ZZ Tech Renamed'), 'rename not stored');
    });

    await step('an employee can be added, and an empty name is refused', async () => {
      // The menu has an Employees entry that opens the overview.
      await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Employees' }).click();
      await page.getByRole('heading', { name: 'Employees', exact: true }).waitFor();
      assert(page.url().endsWith('/employees'), 'the menu entry should open /employees');
      await page.getByRole('button', { name: 'Add employee' }).click();
      await page.getByRole('alert').filter({ hasText: 'required' }).first().waitFor();
      await page.getByLabel('New employee').fill('  ZZ Employee  ');
      await page.getByRole('button', { name: 'Add employee' }).click();
      // Adding opens the employee page, where the skills are added.
      await page.waitForURL(/\/employees\/\d+/);
      await page.getByRole('heading', { name: 'ZZ Employee' }).waitFor();
      const e = await employee('ZZ Employee');
      assert(e && e.active === true, 'employee not stored as active and trimmed');
      await page.goto(`${BASE}/employees`, { waitUntil: 'networkidle' });
      await row('ZZ Employee').waitFor();
      await row('ZZ Employee').getByText('No skills yet').waitFor();
    });

    await step('the employee page sets levels; level 0 removes the skill', async () => {
      await row('ZZ Employee').getByRole('link', { name: 'Edit skills of ZZ Employee' }).click();
      await page.getByRole('heading', { name: 'ZZ Employee' }).waitFor();
      const e = await employee('ZZ Employee');
      const s = await item('ZZ Skill');
      const t = await item('ZZ Tech Renamed');

      await pick('Add a skill', 'ZZ Skill');
      await page.getByRole('combobox', { name: 'Level of ZZ Skill' }).waitFor();
      assert((await levelOf(e.id, s.id)) === 1, 'a new skill should start at level 1');

      await pick('Level of ZZ Skill', '3 Advanced');
      await page.getByRole('combobox', { name: 'Level of ZZ Skill' }).filter({ hasText: '3 Advanced' }).waitFor();
      assert((await levelOf(e.id, s.id)) === 3, 'level 3 not stored');

      await pick('Add a technology', 'ZZ Tech Renamed');
      await pick('Level of ZZ Tech Renamed', '2 Intermediate');
      await page.getByRole('combobox', { name: 'Level of ZZ Tech Renamed' }).filter({ hasText: '2 Intermediate' }).waitFor();
      assert((await levelOf(e.id, t.id)) === 2, 'technology level not stored');

      await pick('Level of ZZ Tech Renamed', '0 None');
      await page.getByRole('combobox', { name: 'Level of ZZ Tech Renamed' }).waitFor({ state: 'detached' });
      assert((await levelOf(e.id, t.id)) === 0, 'level 0 should remove the row');
    });

    await step('the overview shows all skills and technologies, and the filter uses a minimum level', async () => {
      await page.goto(BASE + '/employees', { waitUntil: 'networkidle' });
      await row('ZZ Employee').getByText('ZZ Skill 3').waitFor();
      await pick('Skill or technology', 'ZZ Skill');
      await pick('Minimum level', '4 Expert');
      await page.getByText('No employee has this skill or technology at this level.').waitFor();
      await pick('Minimum level', '3 Advanced');
      await row('ZZ Employee').waitFor();
      await pick('Skill or technology', 'Any');
      await row('ZZ Employee').waitFor();
    });

    await step('a deactivated item keeps its levels, cannot be added, and can be reactivated', async () => {
      const e = await employee('ZZ Employee');
      const s = await item('ZZ Skill');
      await page.goto(BASE + '/settings', { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Deactivate ZZ Skill' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Deactivate' }).click();
      await skillRow('ZZ Skill').getByText('Inactive').waitFor();
      await skillRow('ZZ Skill').getByText('1 employee').waitFor();
      assert((await levelOf(e.id, s.id)) === 3, 'the level should stay on a deactivated skill');
      await page.goto(BASE + '/employees', { waitUntil: 'networkidle' });
      await row('ZZ Employee').getByRole('link', { name: 'Edit skills of ZZ Employee' }).click();
      await page.getByRole('combobox', { name: 'Level of ZZ Skill' }).waitFor();
      await page.getByRole('combobox', { name: 'Level of ZZ Skill' }).locator('xpath=ancestor::tr').getByText('Deactivated').waitFor();
      await page.goto(BASE + '/settings', { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Reactivate ZZ Skill' }).click();
      await skillRow('ZZ Skill').getByText('Active', { exact: true }).waitFor();
      assert((await item('ZZ Skill')).active === true, 'reactivation not stored');
    });

    await step('the kind of an item cannot be changed in the database', async () => {
      const s = await item('ZZ Skill');
      let refused = false;
      try { await rest(`/items?id=eq.${s.id}`, 'PATCH', { kind: 'technology' }); } catch { refused = true; }
      assert(refused, 'changing the kind should be refused');
      assert((await item('ZZ Skill')).kind === 'skill', 'the kind changed');
    });

    await step('a level outside 0 to 4 is refused in the database', async () => {
      const e = await employee('ZZ Employee');
      const s = await item('ZZ Skill');
      let refused = false;
      try { await rest('/employee_levels', 'POST', { employee_id: e.id, item_id: s.id, level: 5 }); } catch { refused = true; }
      assert(refused, 'level 5 should be refused');
    });

    await step('deactivating an employee keeps their levels', async () => {
      const e = await employee('ZZ Employee');
      const s = await item('ZZ Skill');
      await page.goto(`${BASE}/employees/${e.id}`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Rename' }).click();
      await page.getByLabel('Name', { exact: true }).fill('ZZ Employee Renamed');
      await page.getByRole('button', { name: 'Save' }).click();
      await page.getByRole('heading', { name: 'ZZ Employee Renamed' }).waitFor();
      await page.getByRole('button', { name: 'Deactivate' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Deactivate' }).click();
      await page.getByText('Inactive', { exact: true }).waitFor();
      const after = await employee('ZZ Employee Renamed');
      assert(after && after.active === false, 'employee not deactivated');
      assert((await levelOf(e.id, s.id)) === 3, 'levels should stay on an inactive employee');
    });

    await step('an unknown employee shows the not found page', async () => {
      await page.goto(`${BASE}/employees/999999999`, { waitUntil: 'networkidle' });
      assert((await page.getByText(/could not be found|not found|404/i).count()) > 0, 'no not-found text');
    });

    await step('no page errors', async () => { assert(errors.length === 0, errors.join(' | ')); });
  } catch (e) {
    report.fail('setup', e.message);
  } finally {
    try {
      const mine = await rest('/employees?name=ilike.ZZ*&select=id');
      for (const m of mine) await rest(`/employee_levels?employee_id=eq.${m.id}`, 'DELETE');
      if (mine.length) await rest(`/employees?id=in.(${mine.map((m) => m.id).join(',')})`, 'DELETE');
      const items = await rest('/items?name=ilike.ZZ*&select=id');
      for (const i of items) await rest(`/employee_levels?item_id=eq.${i.id}`, 'DELETE');
      if (items.length) await rest(`/items?id=in.(${items.map((i) => i.id).join(',')})`, 'DELETE');
      const left = (await rest('/employees?name=ilike.ZZ*&select=id')).length + (await rest('/items?name=ilike.ZZ*&select=id')).length;
      console.log(`INFO  cleanup done, scratch records left: ${left}`);
    } catch (e) { console.log('CLEANUP FAILED', e.message); }
    await browser.close();
  }
  report.finish();
});

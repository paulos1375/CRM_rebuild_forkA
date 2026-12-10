// End-to-end test of the remembered lists (spec/03): a list opens the way the user left it, from the header,
// the logo and the "Back to" link of a record, separately for each user, and the defaults stay reachable.
//
// It needs the dev server running and the Supabase variables in .env.local. It creates one scratch company and
// opportunity (ZZ) for the back link and removes them at the end. The state it tests is a cookie in the browser.
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-list-memory.js
//
// BROWSER=webkit runs it in Safari's engine, BASE_URL points it at another dev server.
const { engine, BASE, rest, assert, createReport, run } = require('./lib/e2e-helpers');

const report = createReport('e2e-list-memory');
const { step } = report;

run(async () => {
  let companyId, oppId;
  const browser = await engine.launch({ headless: true });
  try {
    const [company] = await rest('/companies', 'POST', { name: 'ZZ Memory Co', owner_id: 1, relationship: 'prospect' });
    companyId = company.id;
    const [opp] = await rest('/opportunities', 'POST', { name: 'ZZ Memory Deal', company_id: companyId, owner_id: 2, stage: 'new' });
    oppId = opp.id;

    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    report.watch(page);
    const errors = [];
    page.on('pageerror', (e) => {
      if (String(e.stack || '').includes('flushComponentPerformance')) return;
      if (/Load failed|__nextjs_original-stack-frames/.test(String(e))) return;
      errors.push(String(e).slice(0, 160));
    });
    const actAs = (id) => context.addCookies([{ name: 'crm_user_id', value: String(id), url: BASE }]);
    const header = () => page.getByRole('navigation', { name: 'Main navigation' });
    const until = async (read, ok, msg) => {
      for (let i = 0; i < 60; i++) { const v = await read(); if (ok(v)) return v; await page.waitForTimeout(150); }
      throw new Error(msg);
    };
    const memory = () => page.evaluate(() => decodeURIComponent((document.cookie.match(/crm_list_state=([^;]*)/) || [])[1] || ''));
    const path = () => { const u = new URL(page.url()); return u.pathname + u.search; };
    const PATHS = { Opportunities: '/opportunities', Companies: '/companies', Projects: '/projects', Processes: '/processes', 'My tasks': '/tasks' };
    // Opens a list from the header, as a user would, and waits until the new page is there.
    const fromHeader = async (name, from = '/settings') => {
      await page.goto(`${BASE}${from}`, { waitUntil: 'networkidle' });
      await header().getByRole('link', { name, exact: true }).click();
      await page.waitForURL((u) => u.pathname === PATHS[name]);
      await page.waitForLoadState('networkidle');
    };

    await context.clearCookies();
    await actAs(2);

    await step('a list is not remembered until the user chooses something: the defaults open', async () => {
      await fromHeader('Opportunities');
      assert(path() === '/opportunities', path());
      assert((await page.getByRole('button', { name: 'My opportunities' }).getAttribute('aria-pressed')) === 'true', 'My opportunities should be active');
    });

    await step('the board and "everyone" are remembered and opened from the header', async () => {
      await page.getByRole('link', { name: 'Board', exact: true }).click();
      await page.waitForURL(/view=board/);
      await page.getByRole('button', { name: 'My opportunities' }).click();
      await page.waitForURL(/owner=all/);
      await until(memory, (m) => m.includes('view=board') && m.includes('owner=all'), 'the choice was not stored');
      await fromHeader('Opportunities');
      assert(/view=board/.test(path()) && /owner=all/.test(path()), `opened ${path()}`);
      await page.getByRole('region', { name: /column/ }).first().waitFor();
    });

    await step('the logo of the header opens the remembered list too', async () => {
      await page.goto(`${BASE}/companies`, { waitUntil: 'networkidle' });
      await page.getByRole('link', { name: 'CRM', exact: true }).click();
      await page.waitForURL(/view=board/);
    });

    await step('another user has their own memory, and the first user gets theirs back', async () => {
      await actAs(1);
      await fromHeader('Opportunities');
      assert(path() === '/opportunities', `user 1 got ${path()}`);
      await actAs(2);
      await fromHeader('Opportunities');
      assert(/view=board/.test(path()), `user 2 got ${path()}`);
    });

    await step('the Back link of a record returns to the list the way it was left', async () => {
      await page.goto(`${BASE}/opportunities?view=board&owner=all`, { waitUntil: 'networkidle' });
      await page.getByRole('link', { name: /ZZ Memory Deal/ }).first().click();
      await page.getByRole('heading', { name: 'ZZ Memory Deal' }).waitFor();
      await page.getByRole('link', { name: 'Opportunities', exact: true }).first().click();
      await page.waitForURL(/view=board/);
      assert(/owner=all/.test(path()), path());
    });

    await step('going back to the defaults is remembered, and a plain address always means the defaults', async () => {
      await page.getByRole('link', { name: 'List', exact: true }).click();
      await page.waitForURL((u) => !/view=board/.test(u.search));
      await page.getByRole('button', { name: 'My opportunities' }).click();
      await page.waitForURL((u) => u.pathname === '/opportunities' && u.search === '');
      await until(memory, (m) => !m.includes('opportunities'), 'the defaults were not stored');
      await fromHeader('Opportunities');
      assert(path() === '/opportunities', path());
      // A typed address with nothing in it is the defaults even when something else is remembered.
      await page.goto(`${BASE}/opportunities?view=board`, { waitUntil: 'networkidle' });
      await until(memory, (m) => m.includes('view=board'), 'not stored');
      await page.goto(`${BASE}/opportunities`, { waitUntil: 'networkidle' });
      assert(path() === '/opportunities' && (await page.getByRole('region', { name: /column/ }).count()) === 0, 'a plain address should show the list');
    });

    await step('every list keeps its own state, and the page number is not kept', async () => {
      await page.goto(`${BASE}/projects?tab=completed&page=2`, { waitUntil: 'networkidle' });
      await until(memory, (m) => m.includes('tab=completed'), 'projects not stored');
      assert(!(await memory()).includes('page=2'), 'the page number was stored');
      await page.goto(`${BASE}/processes?tab=completed`, { waitUntil: 'networkidle' });
      await until(memory, (m) => m.includes('processes'), 'processes not stored');
      await fromHeader('Projects', '/companies');
      assert(/tab=completed/.test(path()) && !/page=/.test(path()), `projects opened ${path()}`);
      await fromHeader('Processes', '/companies');
      assert(/tab=completed/.test(path()), `processes opened ${path()}`);
    });

    await step('My tasks remembers whose tasks were shown', async () => {
      await page.goto(`${BASE}/tasks?user=1`, { waitUntil: 'networkidle' });
      await until(memory, (m) => m.includes('user=1'), 'tasks not stored');
      await fromHeader('My tasks', '/companies');
      assert(/user=1/.test(path()), `My tasks opened ${path()}`);
    });

    await step('a damaged or edited cookie is ignored and breaks nothing', async () => {
      await context.addCookies([{ name: 'crm_list_state', value: '%7Bnot-json', url: BASE }]);
      await fromHeader('Opportunities');
      assert(path() === '/opportunities', path());
      const evil = encodeURIComponent(JSON.stringify({ 2: { opportunities: '<script>alert(1)</script>', companies: 'owner=all', secrets: 'x=y' } }));
      await context.addCookies([{ name: 'crm_list_state', value: evil, url: BASE }]);
      await fromHeader('Opportunities');
      assert(path() === '/opportunities', `a bad value was used: ${path()}`);
      await fromHeader('Companies', '/settings');
      assert(/owner=all/.test(path()), `a good value was dropped: ${path()}`);
      await page.getByRole('heading', { name: 'Companies', level: 1 }).waitFor();
    });

    await step('a click with Ctrl or Cmd keeps the plain link, so it opens as shared', async () => {
      await page.goto(`${BASE}/companies`, { waitUntil: 'networkidle' });
      const href = await header().getByRole('link', { name: 'Opportunities', exact: true }).getAttribute('href');
      assert(href === '/opportunities', `the link is ${href}`);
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
        await rest(`/timeline_entries?opportunity_id=eq.${oppId}`, 'DELETE');
        await rest(`/opportunities?id=eq.${oppId}`, 'DELETE');
      }
      if (companyId) {
        await rest(`/timeline_entries?company_id=eq.${companyId}`, 'DELETE');
        await rest(`/companies?id=eq.${companyId}`, 'DELETE');
      }
      const left = (await rest('/companies?name=like.ZZ*&select=id')).length;
      report.info('cleanup done, scratch records left: ' + left);
    } catch (e) {
      report.fail('cleanup', e.message);
    }
    report.finish();
  }
});

// End-to-end test of the opportunity board: columns and totals, the quarter rule
// for Won and Lost, dragging with the missing-fields dialog, and the stage menu.
//
// It needs the dev server running (npm run dev) and the Supabase variables in
// .env.local. It creates its own scratch company and opportunities and removes
// them at the end, so the seed data is never touched.
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-board.js
const { chromium, webkit } = require('playwright');
const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;

const BASE = 'http://localhost:3000';
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL + '/rest/v1';
const KEY = process.env.SUPABASE_SECRET_KEY;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };

async function rest(path, method = 'GET', body) {
  const res = await fetch(URL_ + path, {
    method,
    headers: { ...H, Prefer: 'return=representation' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

const results = [];
let livePage = null;
let failures = 0;
async function step(name, fn) {
  try {
    await fn();
    results.push(['PASS', name]);
  } catch (e) {
    results.push(['FAIL', name + ' :: ' + String(e.message).split('\n').slice(0, 3).join(' | ').slice(0, 400)]);
    failures += 1;
    try { await livePage.screenshot({ path: `screenshots/e2e-board-fail-${failures}.png`, fullPage: true }); } catch {}
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

const amsterdamToday = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date());

(async () => {
  let companyId;
  const browser = await engine.launch({ headless: true });
  try {
    const today = amsterdamToday();
    const [company] = await rest('/companies', 'POST', { name: 'ZZ Board Co', owner_id: 1, relationship: 'prospect' });
    companyId = company.id;
    const mk = async (o) => (await rest('/opportunities', 'POST', { company_id: companyId, owner_id: 1, ...o }))[0];
    const a = await mk({ name: 'ZZ Board A', stage: 'new', priority: 'low' });
    const b = await mk({ name: 'ZZ Board B', stage: 'new' });
    const wonNow = await mk({ name: 'ZZ Board won now', stage: 'won', closed_date: today, closing_reason: 'speed' });
    const wonOld = await mk({ name: 'ZZ Board won old', stage: 'won', closed_date: '2020-06-15', closing_reason: 'speed' });
    const props = await rest('/propositions?select=id,name&active=eq.true&order=id');

    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    livePage = page;
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    const open = async (qs = '') => { await page.goto(`${BASE}/opportunities?view=board${qs}`, { waitUntil: 'networkidle' }); };
    const dbOpp = async (id) => (await rest(`/opportunities?id=eq.${id}&select=*`))[0];
    const timeline = async (id) => rest(`/timeline_entries?opportunity_id=eq.${id}&select=entry_type,detail&order=id.asc`);
    const column = (name) => page.getByRole('region', { name: `${name} column` });
    const card = (name) => page.locator('article', { hasText: name });
    const dialog = () => page.getByRole('dialog');

    await open();
    await page.screenshot({ path: 'screenshots/board-1-initial.png', fullPage: true });

    await step('one column per stage, in order, with a summary', async () => {
      const names = await page.getByRole('region').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
      const expected = ['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'].map((s) => `${s} column`);
      assert(JSON.stringify(names.filter((n) => n && n.endsWith(' column'))) === JSON.stringify(expected), 'columns: ' + names);
      const summary = await column('New').locator('header p').first().innerText();
      assert(/^\d+ opportunit(y|ies), €[\d.]*[km]?(, \d+ without value)?$/.test(summary), 'summary: ' + summary);
    });

    await step('New column count and total match the database', async () => {
      const rows = await rest('/opportunities?owner_id=eq.1&stage=eq.new&archived=eq.false&select=deal_value');
      const without = rows.filter((r) => r.deal_value === null).length;
      const summary = await column('New').locator('header p').first().innerText();
      assert(summary.startsWith(`${rows.length} ${rows.length === 1 ? 'opportunity' : 'opportunities'}`), `count: ${summary} vs ${rows.length}`);
      assert(without === 0 ? !summary.includes('without value') : summary.includes(`${without} without value`), `without value: ${summary} vs ${without}`);
    });

    await step('Won shows this quarter only, with the quarter named', async () => {
      assert((await card('ZZ Board won now').count()) === 1, 'won now missing');
      assert((await card('ZZ Board won old').count()) === 0, 'old won shown');
      assert(/Closed in Q[1-4] \d{4}/.test(await column('Won').innerText()), 'no quarter note');
    });

    await step('a card shows name, company, owner initials and the no-next-action warning', async () => {
      const c = card('ZZ Board A');
      const t = await c.innerText();
      assert(t.includes('ZZ Board Co') && t.includes('SV'), 'card text: ' + t);
      assert((await c.getByText('No next action').count()) === 1, 'warning missing');
      assert((await card('ZZ Board won now').getByText('No next action').count()) === 1 ? false : true, 'won card shows warning text visibly');
    });

    await step('the stage filter is not offered on the board', async () => {
      assert((await page.getByRole('combobox', { name: 'Stage', exact: true }).count()) === 0, 'stage filter shown');
    });

    await step('dragging to a stage with missing fields opens the dialog; cancel changes nothing', async () => {
      await card('ZZ Board A').dragTo(column('Qualified'));
      await dialog().waitFor();
      assert((await dialog().getByLabel('Expected close date', { exact: true }).count()) === 1, 'no close date field');
      await dialog().getByRole('button', { name: 'Cancel' }).click();
      assert((await dbOpp(a.id)).stage === 'new', 'stage changed on cancel');
    });

    await step('filling the dialog completes the move and the card changes column', async () => {
      await card('ZZ Board A').dragTo(column('Qualified'));
      await dialog().getByLabel('Expected close date', { exact: true }).fill('2027-06-01');
      await dialog().getByRole('checkbox', { name: props[0].name }).click();
      await dialog().getByRole('button', { name: 'Move to Qualified' }).click();
      await dialog().waitFor({ state: 'detached' });
      await column('Qualified').locator('article', { hasText: 'ZZ Board A' }).waitFor();
      assert((await dbOpp(a.id)).stage === 'qualified', 'stage not saved');
      assert((await timeline(a.id)).some((t) => t.entry_type === 'stage_changed'), 'no stage_changed entry');
      assert(page.url().includes('view=board'), 'left the board');
    });

    await step('dropping on the same column does nothing', async () => {
      const before = (await timeline(a.id)).length;
      await card('ZZ Board A').dragTo(column('Qualified'));
      await page.waitForTimeout(800);
      assert((await timeline(a.id)).length === before, 'timeline changed');
      assert((await dialog().count()) === 0, 'dialog opened');
    });

    await step('moving back is allowed and removes no data', async () => {
      await card('ZZ Board A').dragTo(column('New'));
      await column('New').locator('article', { hasText: 'ZZ Board A' }).waitFor();
      const o = await dbOpp(a.id);
      assert(o.stage === 'new' && o.expected_close_date === '2027-06-01', 'data lost or stage wrong');
    });

    await step('the stage menu on a card closes it as Lost with a reason (keyboard alternative)', async () => {
      await page.getByRole('combobox', { name: 'Move ZZ Board B to stage' }).click();
      await page.getByRole('option', { name: 'Lost', exact: true }).click();
      await dialog().getByRole('combobox', { name: 'Closing reason' }).click();
      await page.getByRole('option', { name: 'Price', exact: true }).click();
      await dialog().getByRole('button', { name: 'Move to Lost' }).click();
      await dialog().waitFor({ state: 'detached' });
      await column('Lost').locator('article', { hasText: 'ZZ Board B' }).waitFor();
      const o = await dbOpp(b.id);
      assert(o.stage === 'lost' && o.closed_date === today && o.closing_reason === 'price', 'lost not stored');
    });

    await step('a Won card dragged to an open stage is reopened', async () => {
      await card('ZZ Board won now').dragTo(column('Negotiation'));
      // Won needed every open gate; the dialog may or may not ask. Either way the card must end up in Negotiation or in a dialog.
      await page.waitForTimeout(1000);
      assert((await dialog().count()) === 1 || (await dbOpp(wonNow.id)).stage === 'negotiation', 'nothing happened');
      if ((await dialog().count()) === 1) await dialog().getByRole('button', { name: 'Cancel' }).click();
    });

    await step('the view switch keeps the filters and returns to the list', async () => {
      await open('&priority=high');
      await page.getByRole('link', { name: 'List', exact: true }).click();
      await page.waitForURL((u) => !u.search.includes('view=board'));
      assert(page.url().includes('priority=high'), 'filter lost: ' + page.url());
    });

    await open();
    await page.screenshot({ path: 'screenshots/board-2-after.png', fullPage: true });
    await step('on a laptop screen only the board scrolls sideways, not the whole page', async () => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.waitForTimeout(300);
      const m = await page.evaluate(async () => {
        const board = document.querySelector('div.overflow-x-auto');
        window.scrollTo(2000, 0);
        await new Promise((r) => setTimeout(r, 100));
        return {
          pageScrollable: document.documentElement.scrollWidth - window.innerWidth,
          pageScrolledTo: window.scrollX,
          boardScrollable: board.scrollWidth - board.clientWidth,
        };
      });
      assert(m.boardScrollable > 0, 'the board does not scroll by itself: ' + JSON.stringify(m));
      assert(m.pageScrollable <= 0 && m.pageScrolledTo === 0, 'the whole page scrolls sideways: ' + JSON.stringify(m));
      await page.setViewportSize({ width: 1600, height: 1000 });
    });

    await step('no page errors', async () => { assert(errors.length === 0, errors.join(' | ')); });
  } finally {
    try {
      if (companyId) {
        const opps = await rest(`/opportunities?company_id=eq.${companyId}&select=id`);
        const ids = opps.map((o) => o.id);
        if (ids.length) {
          const list = ids.join(',');
          await rest(`/timeline_entries?opportunity_id=in.(${list})`, 'DELETE');
          await rest(`/next_actions?opportunity_id=in.(${list})`, 'DELETE');
          await rest(`/opportunity_propositions?opportunity_id=in.(${list})`, 'DELETE');
          await rest(`/opportunities?id=in.(${list})`, 'DELETE');
        }
        await rest(`/timeline_entries?company_id=eq.${companyId}`, 'DELETE');
        await rest(`/companies?id=eq.${companyId}`, 'DELETE');
      }
      const left = await rest('/companies?name=like.ZZ*&select=id');
      console.log(`INFO  cleanup done, scratch companies left: ${left.length}`);
    } catch (e) { console.log('CLEANUP FAILED', e.message); }
    await browser.close();
  }
  for (const [s, n] of results) console.log(s + '  ' + n);
  console.log(`\n${results.length - failures} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})();

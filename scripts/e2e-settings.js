// End-to-end test of the proposition settings: the Settings link, adding, validation,
// renaming, the usage count, and deactivating (which keeps the proposition on the
// opportunities that already use it).
//
// It needs the dev server running (npm run dev) and the Supabase variables in
// .env.local. Every record it creates is named "ZZ" and removed at the end.
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-settings.js
const { chromium, webkit } = require('playwright');
const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;

const BASE = 'http://localhost:3000';
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL + '/rest/v1';
const KEY = process.env.SUPABASE_SECRET_KEY;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };

async function rest(path, method = 'GET', body) {
  const res = await fetch(URL_ + path, { method, headers: { ...H, Prefer: 'return=representation' }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

const results = [];
let livePage = null;
let failures = 0;
async function step(name, fn) {
  try { await fn(); results.push(['PASS', name]); }
  catch (e) {
    results.push(['FAIL', name + ' :: ' + String(e.message).split('\n').slice(0, 3).join(' | ').slice(0, 400)]);
    failures += 1;
    try { await livePage.screenshot({ path: `screenshots/e2e-settings-fail-${failures}.png`, fullPage: true }); } catch {}
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

(async () => {
  const browser = await engine.launch({ headless: true });
  let companyId, oppId;
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    livePage = page;
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    const proposition = async (name) => (await rest(`/propositions?name=eq.${encodeURIComponent(name)}`))[0];
    const row = (name) => page.getByRole('row').filter({ hasText: name });

    await page.goto(BASE + '/opportunities', { waitUntil: 'networkidle' });

    await step('Settings is in the main navigation and lists the starting propositions', async () => {
      await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Settings' }).click();
      await page.waitForURL('**/settings');
      await page.getByRole('heading', { name: 'Settings' }).waitFor();
      await row('Software Factory').waitFor();
    });

    await step('an empty name is refused', async () => {
      await page.getByRole('button', { name: 'Add proposition' }).click();
      await page.getByRole('alert').filter({ hasText: 'required' }).waitFor();
    });

    await step('a name over 200 characters is refused', async () => {
      await page.getByLabel('New proposition').fill('x'.repeat(201));
      await page.getByRole('button', { name: 'Add proposition' }).click();
      await page.getByRole('alert').filter({ hasText: 'too long' }).waitFor();
    });

    await step('adding a proposition makes it active and unused', async () => {
      await page.getByLabel('New proposition').fill('  ZZ Proposition  ');
      await page.getByRole('button', { name: 'Add proposition' }).click();
      await row('ZZ Proposition').waitFor();
      await row('ZZ Proposition').getByText('Active', { exact: true }).waitFor();
      await row('ZZ Proposition').getByText('0 opportunities').waitFor();
      const p = await proposition('ZZ Proposition');
      assert(p && p.active === true, 'not stored as active and trimmed');
    });

    await step('renaming changes the name, and an empty name is refused', async () => {
      await page.getByRole('button', { name: 'Rename ZZ Proposition' }).click();
      const input = page.getByLabel('New name for ZZ Proposition');
      await input.fill('   ');
      await page.getByRole('button', { name: 'Save' }).click();
      await page.getByRole('alert').filter({ hasText: 'required' }).waitFor();
      await input.fill('ZZ Renamed');
      await page.getByRole('button', { name: 'Save' }).click();
      await row('ZZ Renamed').waitFor();
      assert(await proposition('ZZ Renamed'), 'rename not stored');
    });

    await step('a duplicate name is refused when adding, ignoring case and spaces', async () => {
      for (const typed of ['zz renamed', '  ZZ RENAMED  ', 'Software Factory']) {
        await page.getByLabel('New proposition').fill(typed);
        await page.getByRole('button', { name: 'Add proposition' }).click();
        await page.getByRole('alert').filter({ hasText: 'already exists' }).waitFor();
      }
      const same = await rest(`/propositions?name=ilike.${encodeURIComponent('zz renamed')}&select=id`);
      assert(same.length === 1, `${same.length} propositions named ZZ Renamed`);
      await page.getByLabel('New proposition').fill('');
    });

    await step('renaming to a name another proposition has is refused, and keeping your own name is fine', async () => {
      await page.getByRole('button', { name: 'Rename ZZ Renamed' }).click();
      const input = page.getByLabel('New name for ZZ Renamed');
      await input.fill('software factory');
      await page.getByRole('button', { name: 'Save' }).click();
      await page.getByRole('alert').filter({ hasText: 'already exists' }).waitFor();
      assert(await proposition('ZZ Renamed'), 'the name changed anyway');
      await input.fill('zz renamed');
      await page.getByRole('button', { name: 'Save' }).click();
      await row('zz renamed').waitFor();
      await page.getByRole('button', { name: 'Rename zz renamed' }).click();
      await page.getByLabel('New name for zz renamed').fill('ZZ Renamed');
      await page.getByRole('button', { name: 'Save' }).click();
      await row('ZZ Renamed').waitFor();
    });

    await step('the database refuses a duplicate name too', async () => {
      const res = await fetch(URL_ + '/propositions', { method: 'POST', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify({ name: 'zz RENAMED' }) });
      assert(res.status === 409, 'status ' + res.status);
      const body = await res.json();
      assert(body.code === '23505', 'code ' + body.code);
    });

    await step('the usage count follows the opportunities that use it', async () => {
      const [company] = await rest('/companies', 'POST', { name: 'ZZ Settings Co', owner_id: 1 });
      companyId = company.id;
      const [opp] = await rest('/opportunities', 'POST', { name: 'ZZ Settings Opp', company_id: companyId, owner_id: 1 });
      oppId = opp.id;
      const p = await proposition('ZZ Renamed');
      await rest('/opportunity_propositions', 'POST', { opportunity_id: oppId, proposition_id: p.id });
      await page.reload({ waitUntil: 'networkidle' });
      await row('ZZ Renamed').getByText('1 opportunity').waitFor();
    });

    await step('deactivating asks first, and the opportunity keeps the proposition', async () => {
      await page.getByRole('button', { name: 'Deactivate ZZ Renamed' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
      assert((await proposition('ZZ Renamed')).active === true, 'deactivated without confirming');
      await page.getByRole('button', { name: 'Deactivate ZZ Renamed' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Deactivate', exact: true }).click();
      await row('ZZ Renamed').getByText('Inactive', { exact: true }).waitFor();
      assert((await proposition('ZZ Renamed')).active === false, 'still active');
      const links = await rest(`/opportunity_propositions?opportunity_id=eq.${oppId}`);
      assert(links.length === 1, 'the opportunity lost its proposition');
      assert((await page.getByRole('button', { name: 'Deactivate ZZ Renamed' }).count()) === 0, 'deactivate still offered');
    });

    await step('no page errors', async () => { assert(errors.length === 0, errors.join(' | ')); });
  } catch (e) {
    results.push(['FAIL', 'setup :: ' + e.message]);
    failures += 1;
  } finally {
    try {
      const mine = await rest('/propositions?name=ilike.ZZ*&select=id');
      if (oppId) {
        await rest(`/opportunity_propositions?opportunity_id=eq.${oppId}`, 'DELETE');
        await rest(`/timeline_entries?opportunity_id=eq.${oppId}`, 'DELETE');
        await rest(`/opportunities?id=eq.${oppId}`, 'DELETE');
      }
      if (companyId) {
        await rest(`/timeline_entries?company_id=eq.${companyId}`, 'DELETE');
        await rest(`/companies?id=eq.${companyId}`, 'DELETE');
      }
      if (mine.length) await rest(`/propositions?id=in.(${mine.map((m) => m.id).join(',')})`, 'DELETE');
      const left = await rest('/propositions?name=ilike.ZZ*&select=id');
      console.log(`INFO  cleanup done, scratch propositions left: ${left.length}`);
    } catch (e) { console.log('CLEANUP FAILED', e.message); }
    await browser.close();
  }
  for (const [s, n] of results) console.log(s + '  ' + n);
  console.log(`\n${results.length - failures} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})();

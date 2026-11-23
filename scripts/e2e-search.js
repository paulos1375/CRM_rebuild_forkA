// End-to-end test of the global search in the header: the minimum length, grouping by
// type, archived records left out, opening a result by click and by keyboard, no results,
// and typed wildcard characters being matched literally.
//
// It needs the dev server running (npm run dev) and the Supabase variables in
// .env.local. Every record it creates is named "ZZ" and removed at the end.
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-search.js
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
    try { await livePage.screenshot({ path: `screenshots/e2e-search-fail-${failures}.png`, fullPage: true }); } catch {}
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

(async () => {
  const browser = await engine.launch({ headless: true });
  const ids = { companies: [], contacts: [], opportunities: [] };
  try {
    const [company] = await rest('/companies', 'POST', { name: 'ZZ Searchable Co', owner_id: 1 });
    const [archived] = await rest('/companies', 'POST', { name: 'ZZ Searchable Archived', owner_id: 1, archived: true });
    const [contact] = await rest('/contacts', 'POST', { first_name: 'Zelda', last_name: 'Zzsearch', company_id: company.id, owner_id: 1 });
    const [archivedContact] = await rest('/contacts', 'POST', { first_name: 'Zora', last_name: 'Zzsearch', company_id: company.id, owner_id: 1, archived: true });
    const [opp] = await rest('/opportunities', 'POST', { name: 'ZZ Searchable Deal', company_id: company.id, owner_id: 1 });
    ids.companies.push(company.id, archived.id);
    ids.contacts.push(contact.id, archivedContact.id);
    ids.opportunities.push(opp.id);

    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    livePage = page;
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    const box = () => page.getByRole('searchbox', { name: 'Search' });
    const panel = () => page.getByRole('search');

    await page.goto(BASE + '/companies', { waitUntil: 'networkidle' });

    await step('the search box is in the header', async () => {
      await box().waitFor();
    });

    await step('one character shows the hint and searches nothing', async () => {
      await box().fill('z');
      await panel().getByText('Type at least 2 characters.').waitFor();
    });

    await step('results are grouped by type', async () => {
      await box().fill('zz search');
      await panel().getByRole('region', { name: 'Companies' }).waitFor();
      await panel().getByRole('region', { name: 'Contacts' }).waitFor();
      await panel().getByRole('region', { name: 'Opportunities' }).waitFor();
      await panel().getByRole('link', { name: /ZZ Searchable Co/ }).first().waitFor();
      await panel().getByRole('link', { name: /Zelda Zzsearch/ }).waitFor();
      await panel().getByRole('link', { name: /ZZ Searchable Deal/ }).waitFor();
    });

    await step('archived companies and contacts are left out', async () => {
      assert((await panel().getByText('ZZ Searchable Archived').count()) === 0, 'archived company shown');
      assert((await panel().getByText('Zora Zzsearch').count()) === 0, 'archived contact shown');
    });

    await step('clicking a result opens the record and closes the panel', async () => {
      await panel().getByRole('link', { name: /Zelda Zzsearch/ }).click();
      await page.waitForURL(`**/contacts/${contact.id}`);
      assert((await panel().getByRole('region', { name: 'Contacts' }).count()) === 0, 'panel still open');
    });

    await step('Enter in the box opens the first result', async () => {
      await box().fill('zz searchable');
      await panel().getByRole('link', { name: /ZZ Searchable Co/ }).first().waitFor();
      await box().press('Enter');
      await page.waitForURL(`**/companies/${company.id}`);
    });

    await step('the arrow keys move through the results and Escape closes the panel', async () => {
      await box().click();
      await box().fill('zz searchable');
      await panel().getByRole('link', { name: /ZZ Searchable Deal/ }).waitFor();
      await box().press('ArrowDown');
      const first = await page.evaluate(() => document.activeElement?.textContent || '');
      assert(first.includes('ZZ Searchable Co'), 'first result not focused: ' + first);
      await page.keyboard.press('ArrowDown');
      const second = await page.evaluate(() => document.activeElement?.textContent || '');
      assert(second.includes('ZZ Searchable Deal'), 'second result not focused: ' + second);
      await page.keyboard.press('Escape');
      assert((await panel().getByRole('region', { name: 'Companies' }).count()) === 0, 'panel still open');
      const inInput = await page.evaluate(() => document.activeElement?.id);
      assert(inInput === 'global-search', 'focus did not return to the box');
    });

    await step('pressing outside the search closes the panel', async () => {
      await box().click();
      await box().fill('zz searchable');
      await panel().getByRole('region', { name: 'Companies' }).waitFor();
      await page.mouse.click(700, 600);
      assert((await panel().getByRole('region', { name: 'Companies' }).count()) === 0, 'panel still open');
    });

    await step('moving focus out of the search closes the panel', async () => {
      await box().click();
      await box().fill('zz searchable');
      await panel().getByRole('region', { name: 'Companies' }).waitFor();
      await page.getByRole('combobox', { name: /acting as/i }).focus();
      await page.waitForTimeout(200);
      assert((await panel().getByRole('region', { name: 'Companies' }).count()) === 0, 'panel still open');
    });

    await step('no results shows a message', async () => {
      await box().fill('qqqqqqzz');
      await panel().getByText(/No results for/).waitFor();
    });

    await step('typed wildcard characters match literally', async () => {
      await box().fill('%%');
      await panel().getByText(/No results for/).waitFor();
      await box().fill('z_');
      await panel().getByText(/No results for/).waitFor();
    });

    await step('no page errors', async () => { assert(errors.length === 0, errors.join(' | ')); });
  } catch (e) {
    results.push(['FAIL', 'setup :: ' + e.message]);
    failures += 1;
  } finally {
    try {
      const list = (a) => a.join(',');
      if (ids.opportunities.length) {
        await rest(`/opportunity_contacts?opportunity_id=in.(${list(ids.opportunities)})`, 'DELETE');
        await rest(`/timeline_entries?opportunity_id=in.(${list(ids.opportunities)})`, 'DELETE');
        await rest(`/opportunities?id=in.(${list(ids.opportunities)})`, 'DELETE');
      }
      if (ids.contacts.length) {
        await rest(`/timeline_entries?contact_id=in.(${list(ids.contacts)})`, 'DELETE');
        await rest(`/contacts?id=in.(${list(ids.contacts)})`, 'DELETE');
      }
      if (ids.companies.length) {
        await rest(`/timeline_entries?company_id=in.(${list(ids.companies)})`, 'DELETE');
        await rest(`/companies?id=in.(${list(ids.companies)})`, 'DELETE');
      }
      const left = await rest('/companies?name=ilike.ZZ*&select=id');
      console.log(`INFO  cleanup done, scratch companies left: ${left.length}`);
    } catch (e) { console.log('CLEANUP FAILED', e.message); }
    await browser.close();
  }
  for (const [s, n] of results) console.log(s + '  ' + n);
  console.log(`\n${results.length - failures} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})();

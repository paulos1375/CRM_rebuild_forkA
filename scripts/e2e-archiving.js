// End-to-end test of archiving: archive and restore from the record pages, the rule that a
// company with open opportunities cannot be archived, the rule that an open opportunity
// cannot be restored under an archived company, the archived and restored timeline
// entries, the Archived views, and an archived contact staying visible on an opportunity.
//
// It needs the dev server running (npm run dev) and the Supabase variables in
// .env.local. Every record it creates is named "ZZ" and removed at the end.
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-archiving.js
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
    try { await livePage.screenshot({ path: `screenshots/e2e-archive-fail-${failures}.png`, fullPage: true }); } catch {}
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

(async () => {
  const browser = await engine.launch({ headless: true });
  let companyId, oppId, contactId;
  try {
    const [company] = await rest('/companies', 'POST', { name: 'ZZ Archive Co', owner_id: 1 });
    companyId = company.id;
    const [opp] = await rest('/opportunities', 'POST', { name: 'ZZ Archive Opp', company_id: companyId, owner_id: 1 });
    oppId = opp.id;
    const [contact] = await rest('/contacts', 'POST', { first_name: 'Zed', last_name: 'Zzarchive', company_id: companyId, owner_id: 1 });
    contactId = contact.id;
    await rest('/opportunity_contacts', 'POST', { opportunity_id: oppId, contact_id: contactId, role: 'decision_maker' });

    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    livePage = page;
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    const go = async (path) => { await page.goto(BASE + path, { waitUntil: 'networkidle' }); };
    const dialog = () => page.getByRole('dialog');
    const flag = async (table, id) => (await rest(`/${table}?id=eq.${id}&select=archived`))[0].archived;
    const entries = async (col, id) => rest(`/timeline_entries?${col}=eq.${id}&select=entry_type,detail&order=id`);
    const archiveVia = async () => {
      await page.getByRole('button', { name: 'Archive', exact: true }).click();
      await dialog().getByRole('button', { name: 'Archive', exact: true }).click();
    };

    await step('a company with an open opportunity cannot be archived', async () => {
      await go(`/companies/${companyId}`);
      await archiveVia();
      await dialog().getByRole('alert').filter({ hasText: '1 open opportunity' }).waitFor();
      assert((await flag('companies', companyId)) === false, 'company was archived');
      await dialog().getByRole('button', { name: 'Cancel' }).click();
    });

    await step('archiving an opportunity keeps its stage and logs an entry', async () => {
      await go(`/opportunities/${oppId}`);
      await archiveVia();
      await page.getByText('Archived', { exact: true }).first().waitFor();
      await page.getByRole('button', { name: 'Restore' }).waitFor();
      const [row] = await rest(`/opportunities?id=eq.${oppId}&select=archived,stage`);
      assert(row.archived === true && row.stage === 'new', `unexpected state ${JSON.stringify(row)}`);
      const log = await entries('opportunity_id', oppId);
      assert(log.some((e) => e.entry_type === 'archived' && e.detail === 'Opportunity archived'), 'no archived entry');
    });

    await step('the archived opportunity is gone from the list and shown in the Archived view', async () => {
      await go('/opportunities?owner=all');
      assert((await page.getByText('ZZ Archive Opp').count()) === 0, 'still on the list');
      await go('/opportunities/archived');
      await page.getByRole('link', { name: 'ZZ Archive Opp' }).waitFor();
    });

    await step('the company can now be archived, with an entry', async () => {
      await go(`/companies/${companyId}`);
      await archiveVia();
      await page.getByRole('button', { name: 'Restore' }).waitFor();
      assert((await flag('companies', companyId)) === true, 'company not archived');
      const log = await entries('company_id', companyId);
      assert(log.some((e) => e.entry_type === 'archived' && e.detail === 'Company archived'), 'no archived entry');
    });

    await step('the archived company is gone from the list and shown in the Archived view', async () => {
      await go('/companies');
      assert((await page.getByText('ZZ Archive Co').count()) === 0, 'still on the list');
      await go('/companies/archived');
      await page.getByRole('link', { name: 'ZZ Archive Co' }).waitFor();
    });

    await step('an open opportunity cannot be restored under an archived company', async () => {
      await go(`/opportunities/${oppId}`);
      await page.getByRole('button', { name: 'Restore' }).click();
      await page.getByRole('alert').filter({ hasText: 'Restore the company first' }).waitFor();
      assert((await flag('opportunities', oppId)) === true, 'opportunity was restored');
    });

    await step('restoring the company logs an entry and brings it back to the list', async () => {
      await go(`/companies/${companyId}`);
      await page.getByRole('button', { name: 'Restore' }).click();
      await page.getByRole('button', { name: 'Archive', exact: true }).waitFor();
      assert((await flag('companies', companyId)) === false, 'company still archived');
      const log = await entries('company_id', companyId);
      assert(log.some((e) => e.entry_type === 'restored' && e.detail === 'Company restored'), 'no restored entry');
      await go('/companies');
      await page.getByRole('link', { name: 'ZZ Archive Co' }).waitFor();
    });

    await step('restoring the opportunity works once the company is active', async () => {
      await go(`/opportunities/${oppId}`);
      await page.getByRole('button', { name: 'Restore' }).click();
      await page.getByRole('button', { name: 'Archive', exact: true }).waitFor();
      assert((await flag('opportunities', oppId)) === false, 'opportunity still archived');
      const log = await entries('opportunity_id', oppId);
      assert(log.some((e) => e.entry_type === 'restored'), 'no restored entry');
    });

    await step('an archived contact stays visible, marked, on its opportunity', async () => {
      await go(`/contacts/${contactId}`);
      await archiveVia();
      await page.getByRole('button', { name: 'Restore' }).waitFor();
      assert((await flag('contacts', contactId)) === true, 'contact not archived');
      await go(`/opportunities/${oppId}`);
      await page.getByRole('link', { name: 'Zed Zzarchive' }).waitFor();
      await page.getByText('Archived', { exact: true }).first().waitFor();
      await go('/contacts');
      assert((await page.getByText('Zzarchive').count()) === 0, 'archived contact still on the list');
      await go('/contacts/archived');
      await page.getByRole('link', { name: 'Zed Zzarchive' }).waitFor();
    });

    await step('restoring the contact logs an entry', async () => {
      await go(`/contacts/${contactId}`);
      await page.getByRole('button', { name: 'Restore' }).click();
      await page.getByRole('button', { name: 'Archive', exact: true }).waitFor();
      const log = await entries('contact_id', contactId);
      assert(log.some((e) => e.entry_type === 'archived') && log.some((e) => e.entry_type === 'restored'), 'entries missing');
    });

    await step('the three Archived views open from the list pages', async () => {
      for (const [path, heading] of [['/companies', 'Archived companies'], ['/contacts', 'Archived contacts'], ['/opportunities', 'Archived opportunities']]) {
        await go(path);
        await page.getByRole('link', { name: 'Archived', exact: true }).click();
        await page.getByRole('heading', { name: heading }).waitFor();
      }
    });

    await step('no page errors', async () => { assert(errors.length === 0, errors.join(' | ')); });
  } catch (e) {
    results.push(['FAIL', 'setup :: ' + e.message]);
    failures += 1;
  } finally {
    try {
      if (oppId) {
        await rest(`/opportunity_contacts?opportunity_id=eq.${oppId}`, 'DELETE');
        await rest(`/timeline_entries?opportunity_id=eq.${oppId}`, 'DELETE');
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
      const left = await rest('/companies?name=ilike.ZZ*&select=id');
      console.log(`INFO  cleanup done, scratch companies left: ${left.length}`);
    } catch (e) { console.log('CLEANUP FAILED', e.message); }
    await browser.close();
  }
  for (const [s, n] of results) console.log(s + '  ' + n);
  console.log(`\n${results.length - failures} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})();

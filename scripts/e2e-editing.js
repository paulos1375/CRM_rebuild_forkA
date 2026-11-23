// End-to-end test of editing companies and contacts in place, moving a contact to
// another company, and moving an opportunity to another company.
//
// It needs the dev server running (npm run dev) and the Supabase variables in
// .env.local. It creates its own scratch records and removes them at the end, so
// the seed data is never touched.
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-editing.js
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
    try { await livePage.screenshot({ path: `screenshots/e2e-edit-fail-${failures}.png`, fullPage: true }); } catch {}
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

(async () => {
  let companyId, otherCompanyId, contactId, oppId;
  const browser = await engine.launch({ headless: true });
  try {
    const [company] = await rest('/companies', 'POST', { name: 'ZZ Edit Co', owner_id: 1, relationship: 'prospect' });
    companyId = company.id;
    const [other] = await rest('/companies', 'POST', { name: 'ZZ Target Co', owner_id: 1 });
    otherCompanyId = other.id;
    const [contact] = await rest('/contacts', 'POST', { first_name: 'Edda', last_name: 'Zzedit', company_id: companyId, owner_id: 1 });
    contactId = contact.id;
    const [opp] = await rest('/opportunities', 'POST', { name: 'ZZ Edit Deal', company_id: companyId, owner_id: 1, stage: 'new' });
    oppId = opp.id;
    await rest('/opportunity_contacts', 'POST', { opportunity_id: oppId, contact_id: contactId, role: 'champion' });

    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    livePage = page;
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    const go = async (path) => { await page.goto(BASE + path, { waitUntil: 'networkidle' }); };
    const dbCompany = async () => (await rest(`/companies?id=eq.${companyId}`))[0];
    const dbContact = async () => (await rest(`/contacts?id=eq.${contactId}`))[0];
    const dbOpp = async () => (await rest(`/opportunities?id=eq.${oppId}`))[0];
    const entries = async (col, id) => rest(`/timeline_entries?${col}=eq.${id}&select=entry_type,detail,actor_id&order=id`);
    const edit = async (label) => page.getByRole('button', { name: `Edit ${label}` }).click();
    const typeAndSave = async (label, value) => {
      await edit(label);
      await page.getByLabel(label, { exact: true }).fill(value);
      await page.getByRole('button', { name: 'Save' }).click();
    };
    const pick = async (label, option) => {
      await edit(label);
      await page.getByRole('option', { name: option, exact: true }).click();
    };

    await go(`/companies/${companyId}`);

    await step('edit company text fields: website, industry, country, city', async () => {
      await typeAndSave('Website', 'zzedit.example');
      await page.getByRole('link', { name: 'zzedit.example' }).waitFor();
      await typeAndSave('Industry', '  Software  ');
      await page.getByText('Software', { exact: true }).waitFor();
      await typeAndSave('Country', 'Germany');
      await typeAndSave('City', 'Berlin');
      await page.getByText('Berlin', { exact: true }).waitFor();
      const c = await dbCompany();
      assert(c.website === 'zzedit.example' && c.industry === 'Software' && c.country === 'Germany' && c.city === 'Berlin', JSON.stringify(c));
    });

    await step('an empty name is refused with a message and nothing is stored', async () => {
      await edit('Name');
      await page.getByLabel('Name', { exact: true }).fill('   ');
      await page.getByRole('button', { name: 'Save' }).click();
      await page.getByRole('alert').filter({ hasText: 'required' }).waitFor();
      assert((await dbCompany()).name === 'ZZ Edit Co', 'name changed');
      await page.getByRole('button', { name: 'Cancel' }).click();
    });

    await step('a name over 200 characters is refused', async () => {
      await edit('Name');
      await page.getByLabel('Name', { exact: true }).fill('x'.repeat(201));
      await page.getByRole('button', { name: 'Save' }).click();
      await page.getByRole('alert').filter({ hasText: 'too long' }).waitFor();
      await page.getByRole('button', { name: 'Cancel' }).click();
    });

    await step('rename the company', async () => {
      await typeAndSave('Name', 'ZZ Edit Co Renamed');
      await page.getByRole('heading', { name: 'ZZ Edit Co Renamed' }).waitFor();
      assert((await dbCompany()).name === 'ZZ Edit Co Renamed', 'name not saved');
    });

    await step('set and clear the size; change the relationship by hand', async () => {
      await pick('Size', '51-200');
      await page.getByRole('button', { name: 'Edit Size' }).waitFor();
      await page.waitForFunction(() => document.querySelector('dd')?.textContent !== undefined);
      await page.getByText('51-200', { exact: true }).waitFor();
      assert((await dbCompany()).size === '51_200', 'size not saved');
      await pick('Size', 'Not set');
      await page.getByRole('button', { name: 'Edit Size' }).waitFor();
      assert((await dbCompany()).size === null, 'size not cleared');
      await pick('Relationship', 'Customer');
      await page.getByRole('button', { name: 'Edit Relationship' }).waitFor();
      assert((await dbCompany()).relationship === 'customer', 'relationship not saved');
    });

    await step('changing the company owner logs an owner change on the company', async () => {
      await pick('Owner', 'Daan Jansen');
      await page.getByText('Owner changed from Sophie de Vries to Daan Jansen').waitFor();
      assert((await dbCompany()).owner_id === 2, 'owner not saved');
      const log = await entries('company_id', companyId);
      assert(log.filter((e) => e.entry_type === 'owner_changed').length === 1, 'expected one owner_changed entry');
      assert(log.find((e) => e.entry_type === 'owner_changed').actor_id !== null, 'no actor');
    });

    await step('editing other fields adds no timeline entry', async () => {
      const before = (await entries('company_id', companyId)).length;
      await typeAndSave('City', 'Hamburg');
      await page.getByText('Hamburg', { exact: true }).waitFor();
      assert((await entries('company_id', companyId)).length === before, 'unexpected entry');
    });

    await page.screenshot({ path: 'screenshots/edit-1-company.png', fullPage: true });

    await go(`/contacts/${contactId}`);

    await step('edit contact name, email, phone and job title', async () => {
      await typeAndSave('First name', 'Edwina');
      await typeAndSave('Last name', 'Zzchanged');
      await typeAndSave('Email', 'edwina@zz.example');
      await typeAndSave('Phone', 'call the office');
      await typeAndSave('Job title', 'CFO');
      await page.getByText('CFO', { exact: true }).waitFor();
      const c = await dbContact();
      assert(c.first_name === 'Edwina' && c.last_name === 'Zzchanged' && c.email === 'edwina@zz.example' && c.phone === 'call the office' && c.job_title === 'CFO', JSON.stringify(c));
    });

    await step('an email that does not look like one is refused; an empty one clears it', async () => {
      await edit('Email');
      await page.getByLabel('Email', { exact: true }).fill('not-an-email');
      await page.getByRole('button', { name: 'Save' }).click();
      await page.getByRole('alert').filter({ hasText: 'not valid' }).waitFor();
      assert((await dbContact()).email === 'edwina@zz.example', 'email overwritten');
      await page.getByLabel('Email', { exact: true }).fill('');
      await page.getByRole('button', { name: 'Save' }).click();
      await page.getByRole('button', { name: 'Edit Email' }).waitFor();
      assert((await dbContact()).email === null, 'email not cleared');
    });

    await step('changing the contact owner logs an owner change on the contact', async () => {
      await pick('Owner', 'Daan Jansen');
      await page.getByText('Owner changed from Sophie de Vries to Daan Jansen').waitFor();
      assert((await dbContact()).owner_id === 2, 'owner not saved');
    });

    await step('moving the contact to another company logs "company changed" and keeps its links', async () => {
      await pick('Company', 'ZZ Target Co');
      await page.getByText('Company changed from ZZ Edit Co Renamed to ZZ Target Co').waitFor();
      assert((await dbContact()).company_id === otherCompanyId, 'company not saved');
      const links = await rest(`/opportunity_contacts?contact_id=eq.${contactId}&select=role`);
      assert(links.length === 1 && links[0].role === 'champion', 'link lost or changed');
      await page.getByText('(now at ZZ Target Co)').waitFor();
    });

    await step('removing the contact’s company logs it', async () => {
      await pick('Company', 'No company');
      await page.getByText('Company removed (was ZZ Target Co)').waitFor();
      assert((await dbContact()).company_id === null, 'company not cleared');
    });

    await go(`/opportunities/${oppId}`);

    await step('moving an opportunity to another company logs it and keeps linked contacts', async () => {
      await pick('Company', 'ZZ Target Co');
      await page.getByText('Company changed from ZZ Edit Co Renamed to ZZ Target Co').waitFor();
      assert((await dbOpp()).company_id === otherCompanyId, 'company not saved');
      const links = await rest(`/opportunity_contacts?opportunity_id=eq.${oppId}&select=id`);
      assert(links.length === 1, 'link lost');
      const log = await entries('opportunity_id', oppId);
      assert(log.some((e) => e.entry_type === 'company_changed'), 'no company_changed entry');
    });

    await step('the opportunity page shows the new company as a link', async () => {
      await page.getByRole('link', { name: 'ZZ Target Co' }).first().waitFor();
    });

    await page.screenshot({ path: 'screenshots/edit-2-opportunity.png', fullPage: true });

    await step('no page errors', async () => { assert(errors.length === 0, errors.join(' | ')); });
  } finally {
    try {
      const companies = [companyId, otherCompanyId].filter(Boolean);
      if (companies.length) {
        const list = companies.join(',');
        const opps = await rest(`/opportunities?company_id=in.(${list})&select=id`);
        const oppIds = opps.map((o) => o.id).join(',');
        if (oppIds) {
          await rest(`/opportunity_contacts?opportunity_id=in.(${oppIds})`, 'DELETE');
          await rest(`/timeline_entries?opportunity_id=in.(${oppIds})`, 'DELETE');
          await rest(`/opportunities?id=in.(${oppIds})`, 'DELETE');
        }
        if (contactId) {
          await rest(`/timeline_entries?contact_id=eq.${contactId}`, 'DELETE');
          await rest(`/contacts?id=eq.${contactId}`, 'DELETE');
        }
        await rest(`/timeline_entries?company_id=in.(${list})`, 'DELETE');
        await rest(`/companies?id=in.(${list})`, 'DELETE');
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

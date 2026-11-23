// End-to-end test of creating records: the Add buttons on the lists and the company
// page, validation, duplicate warnings, creating a company while creating an
// opportunity, and creating a contact while linking one.
//
// It needs the dev server running (npm run dev) and the Supabase variables in
// .env.local. Every record it creates is named or addressed "ZZ" / "zz.example" and
// removed at the end, so the seed data is never touched.
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-creating.js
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
    try { await livePage.screenshot({ path: `screenshots/e2e-create-fail-${failures}.png`, fullPage: true }); } catch {}
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

(async () => {
  const browser = await engine.launch({ headless: true });
  try {
    // An existing contact to trigger the duplicate email warning.
    const [seedCompany] = await rest('/companies', 'POST', { name: 'ZZ Existing Co', owner_id: 1 });
    await rest('/contacts', 'POST', { first_name: 'Ella', last_name: 'Zzexisting', email: 'ella@zz.example', company_id: seedCompany.id, owner_id: 1 });

    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    livePage = page;
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    const go = async (path) => { await page.goto(BASE + path, { waitUntil: 'networkidle' }); };
    const dialog = () => page.getByRole('dialog');
    const choose = async (label, option) => {
      await dialog().getByRole('combobox', { name: label, exact: true }).click();
      await page.getByRole('option', { name: option, exact: true }).click();
    };
    const idFromUrl = () => Number(page.url().split('/').pop());
    const company = async (name) => (await rest(`/companies?name=eq.${encodeURIComponent(name)}&order=id`));
    const entries = async (col, id) => rest(`/timeline_entries?${col}=eq.${id}&select=entry_type,detail,actor_id`);

    let companyId;

    await go('/companies');

    await step('the company list has an Add company button; the form asks for the name first', async () => {
      await page.getByRole('button', { name: 'Add company' }).click();
      const first = await dialog().getByRole('textbox').first().getAttribute('id');
      assert(first === 'new-company-name', 'name is not the first field: ' + first);
    });

    await step('an empty name is refused', async () => {
      await dialog().getByRole('button', { name: 'Create company' }).click();
      await dialog().getByRole('alert').filter({ hasText: 'required' }).waitFor();
    });

    await step('a name over 200 characters is refused', async () => {
      await dialog().getByLabel('Name', { exact: false }).first().fill('x'.repeat(201));
      await dialog().getByRole('button', { name: 'Create company' }).click();
      await dialog().getByRole('alert').filter({ hasText: 'too long' }).waitFor();
    });

    await step('create a company: it opens, has the defaults and a "created" entry', async () => {
      await dialog().locator('#new-company-name').fill('  ZZ Create Co  ');
      await choose('Relationship', 'Customer');
      await dialog().locator('#new-company-city').fill('Utrecht');
      await dialog().getByRole('button', { name: 'Create company' }).click();
      await page.waitForURL(/\/companies\/\d+$/);
      companyId = idFromUrl();
      await page.getByRole('heading', { name: 'ZZ Create Co' }).waitFor();
      const [c] = await company('ZZ Create Co');
      assert(c && c.id === companyId, 'company not stored with a trimmed name');
      assert(c.relationship === 'customer' && c.city === 'Utrecht' && c.owner_id === 1 && c.created_by === 1, JSON.stringify(c));
      const log = await entries('company_id', companyId);
      assert(log.length === 1 && log[0].entry_type === 'created' && log[0].detail === 'Company created' && log[0].actor_id === 1, JSON.stringify(log));
    });

    await go('/companies');

    await step('typing the same name (any case, extra spaces) warns, and similar names are suggested', async () => {
      await page.getByRole('button', { name: 'Add company' }).click();
      await dialog().locator('#new-company-name').fill('  zz CREATE co ');
      await dialog().getByText(/already exists/).waitFor();
      await dialog().locator('#new-company-name').fill('ZZ Create');
      await dialog().getByText('Similar companies:').waitFor();
      await dialog().getByRole('link', { name: 'ZZ Create Co' }).waitFor();
    });

    await step('the warning never blocks: the duplicate can still be created', async () => {
      await dialog().locator('#new-company-name').fill('zz create co');
      await dialog().getByText(/already exists/).waitFor();
      await dialog().getByRole('button', { name: 'Create company' }).click();
      await page.waitForURL(/\/companies\/\d+$/);
      assert(idFromUrl() !== companyId, 'no new company');
      assert((await rest('/companies?name=ilike.zz create co&select=id')).length === 2, 'expected two companies');
    });

    await go('/contacts');

    await step('the contact form needs first and last name, and a sensible email', async () => {
      await page.getByRole('button', { name: 'Add contact' }).click();
      await dialog().getByRole('button', { name: 'Create contact' }).click();
      await dialog().getByRole('alert').filter({ hasText: 'required' }).nth(1).waitFor();
      assert((await dialog().getByRole('alert').filter({ hasText: 'required' }).count()) === 2, 'expected two required messages');
      await dialog().locator('#new-contact-first').fill('Zoe');
      await dialog().locator('#new-contact-last').fill('Zzcreate');
      await dialog().locator('#new-contact-email').fill('not-an-email');
      await dialog().getByRole('button', { name: 'Create contact' }).click();
      await dialog().getByRole('alert').filter({ hasText: 'not valid' }).waitFor();
    });

    await step('an email that exists already warns, in any case', async () => {
      await dialog().locator('#new-contact-email').fill(' ELLA@ZZ.example ');
      await dialog().getByText(/Ella Zzexisting already has this email/).waitFor();
    });

    await step('create a contact with a company and another owner', async () => {
      await dialog().locator('#new-contact-email').fill('zoe@zz.example');
      await dialog().locator('#new-contact-job').fill('CTO');
      await choose('Company', 'ZZ Create Co');
      await choose('Owner', 'Daan Jansen');
      await dialog().getByRole('button', { name: 'Create contact' }).click();
      await page.waitForURL(/\/contacts\/\d+$/);
      const id = idFromUrl();
      const [c] = await rest(`/contacts?id=eq.${id}`);
      assert(c.first_name === 'Zoe' && c.email === 'zoe@zz.example' && c.job_title === 'CTO' && c.company_id === companyId && c.owner_id === 2 && c.created_by === 1, JSON.stringify(c));
      const log = await entries('contact_id', id);
      assert(log.length === 1 && log[0].detail === 'Contact created', JSON.stringify(log));
    });

    await go('/opportunities');

    await step('the opportunity form needs a name and a company', async () => {
      await page.getByRole('button', { name: 'Add opportunity' }).click();
      await dialog().getByRole('button', { name: 'Create opportunity' }).click();
      await dialog().getByRole('alert').filter({ hasText: 'required' }).nth(1).waitFor();
      assert((await dialog().getByRole('alert').filter({ hasText: 'required' }).count()) === 2, 'expected two required messages');
    });

    await step('create an opportunity with a new company that has only a name', async () => {
      await dialog().locator('#new-opportunity-name').fill('ZZ Inline Deal');
      await choose('Company', 'Create new company…');
      await dialog().locator('#new-opportunity-new-company').fill('ZZ Inline Co');
      await choose('Priority', 'High');
      await dialog().getByRole('button', { name: 'Create opportunity' }).click();
      await page.waitForURL(/\/opportunities\/\d+$/);
      const id = idFromUrl();
      const [o] = await rest(`/opportunities?id=eq.${id}`);
      assert(o.stage === 'new' && o.priority === 'high' && o.owner_id === 1 && o.created_by === 1 && o.name === 'ZZ Inline Deal', JSON.stringify(o));
      const [c] = await company('ZZ Inline Co');
      assert(c && o.company_id === c.id && c.relationship === 'prospect' && c.owner_id === 1, 'inline company wrong');
      assert((await entries('company_id', c.id)).some((e) => e.detail === 'Company created'), 'no created entry on the new company');
      assert((await entries('opportunity_id', id)).some((e) => e.detail === 'Opportunity created'), 'no created entry on the opportunity');
      await page.getByText('Opportunity created').first().waitFor();
    });

    await step('a new company that already exists by name warns while typing', async () => {
      await go('/opportunities');
      await page.getByRole('button', { name: 'Add opportunity' }).click();
      await choose('Company', 'Create new company…');
      await dialog().locator('#new-opportunity-new-company').fill('zz inline co');
      await dialog().getByText(/already exists/).waitFor();
      await dialog().getByRole('button', { name: 'Cancel' }).click();
    });

    await go(`/companies/${companyId}`);

    await step('from a company page: add a contact for that company, and stay on the page', async () => {
      await page.getByRole('button', { name: 'Add contact' }).click();
      assert((await dialog().getByRole('combobox', { name: 'Company' }).count()) === 0, 'company should be fixed');
      await dialog().getByText('The contact will belong to ZZ Create Co.').waitFor();
      await dialog().locator('#new-contact-first').fill('Yara');
      await dialog().locator('#new-contact-last').fill('Zzcompanypage');
      await dialog().getByRole('button', { name: 'Create contact' }).click();
      await dialog().waitFor({ state: 'detached' });
      assert(page.url().endsWith(`/companies/${companyId}`), 'left the company page');
      await page.getByRole('link', { name: 'Yara Zzcompanypage' }).waitFor();
      const [c] = await rest('/contacts?last_name=eq.Zzcompanypage');
      assert(c.company_id === companyId, 'wrong company');
    });

    await step('from a company page: add an opportunity for that company', async () => {
      await page.getByRole('button', { name: 'Add opportunity' }).click();
      await dialog().getByText('The opportunity will belong to ZZ Create Co.').waitFor();
      await dialog().locator('#new-opportunity-name').fill('ZZ Company Page Deal');
      await dialog().getByRole('button', { name: 'Create opportunity' }).click();
      await page.waitForURL(/\/opportunities\/\d+$/);
      const [o] = await rest(`/opportunities?id=eq.${idFromUrl()}`);
      assert(o.company_id === companyId && o.stage === 'new', JSON.stringify(o));
      await page.getByRole('link', { name: 'ZZ Create Co' }).first().waitFor();
    });

    await page.screenshot({ path: 'screenshots/create-1-opportunity.png', fullPage: true });

    await step('while linking a contact: create a new one with only a name, it joins the company', async () => {
      await page.getByRole('button', { name: 'Link contact' }).click();
      await dialog().getByRole('button', { name: 'Create new contact' }).click();
      await dialog().locator('#link-new-first').fill('Nina');
      await dialog().locator('#link-new-last').fill('Zzlinked');
      await dialog().getByRole('button', { name: 'Create and link' }).click();
      await dialog().getByRole('alert').filter({ hasText: 'required' }).waitFor();
      await dialog().getByRole('combobox', { name: 'Role' }).click();
      await page.getByRole('option', { name: 'Champion', exact: true }).click();
      await dialog().getByRole('button', { name: 'Create and link' }).click();
      await dialog().waitFor({ state: 'detached' });
      await page.getByRole('link', { name: 'Nina Zzlinked' }).waitFor();
      const [c] = await rest('/contacts?last_name=eq.Zzlinked');
      assert(c.company_id === companyId && c.first_name === 'Nina', JSON.stringify(c));
      const links = await rest(`/opportunity_contacts?contact_id=eq.${c.id}&select=role`);
      assert(links.length === 1 && links[0].role === 'champion', 'link missing');
      assert((await entries('contact_id', c.id)).some((e) => e.detail === 'Contact created'), 'no created entry');
    });

    await step('no page errors', async () => { assert(errors.length === 0, errors.join(' | ')); });
  } finally {
    try {
      const companies = await rest('/companies?name=ilike.ZZ*&select=id');
      const companyIds = companies.map((c) => c.id).join(',');
      const byCompany = companyIds ? await rest(`/contacts?company_id=in.(${companyIds})&select=id`) : [];
      const byEmail = await rest('/contacts?email=ilike.*zz.example&select=id');
      const contactIds = [...new Set([...byCompany, ...byEmail].map((c) => c.id))].join(',');
      const opps = companyIds ? await rest(`/opportunities?company_id=in.(${companyIds})&select=id`) : [];
      const oppIds = opps.map((o) => o.id).join(',');
      if (oppIds) {
        await rest(`/opportunity_contacts?opportunity_id=in.(${oppIds})`, 'DELETE');
        await rest(`/timeline_entries?opportunity_id=in.(${oppIds})`, 'DELETE');
        await rest(`/opportunities?id=in.(${oppIds})`, 'DELETE');
      }
      if (contactIds) {
        await rest(`/opportunity_contacts?contact_id=in.(${contactIds})`, 'DELETE');
        await rest(`/timeline_entries?contact_id=in.(${contactIds})`, 'DELETE');
        await rest(`/contacts?id=in.(${contactIds})`, 'DELETE');
      }
      if (companyIds) {
        await rest(`/timeline_entries?company_id=in.(${companyIds})`, 'DELETE');
        await rest(`/companies?id=in.(${companyIds})`, 'DELETE');
      }
      const left = await rest('/companies?name=ilike.ZZ*&select=id');
      const leftContacts = await rest('/contacts?email=ilike.*zz.example&select=id');
      console.log(`INFO  cleanup done, scratch companies left: ${left.length}, contacts left: ${leftContacts.length}`);
    } catch (e) { console.log('CLEANUP FAILED', e.message); }
    await browser.close();
  }
  for (const [s, n] of results) console.log(s + '  ' + n);
  console.log(`\n${results.length - failures} passed, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})();

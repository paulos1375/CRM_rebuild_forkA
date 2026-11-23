// End-to-end test of company logos: the credit link, the letter fallback, and (when the
// server has a LOGO_DEV_TOKEN) the logo in the company, opportunity and contact lists, on the
// board, on the record pages, in the dialogs and in search, plus a 404 from the service
// falling back to the letter. The Logo.dev request is intercepted, so no real service is used.
//
// The image steps need the app to run with a LOGO_DEV_TOKEN. Without it they are skipped and
// say so. To run them against a production build on another port:
//   LOGO_DEV_TOKEN=pk_test npm run build && LOGO_DEV_TOKEN=pk_test npx next start -p 3001
//   BASE_URL=http://localhost:3001 node .claude/skills/playwright-skill/run.js scripts/e2e-logos.js
//
// Every record it creates is named "ZZ" and removed at the end.
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-logos.js
const { chromium, webkit } = require('playwright');
const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL + '/rest/v1';
const KEY = process.env.SUPABASE_SECRET_KEY;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

async function rest(path, method = 'GET', body) {
  const res = await fetch(URL_ + path, { method, headers: { ...H, Prefer: 'return=representation' }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

const results = [];
let livePage = null;
let failures = 0;
let withToken = false;
async function step(name, fn, needsToken = false) {
  if (needsToken && !withToken) { results.push(['SKIP', name + ' (no LOGO_DEV_TOKEN on the server)']); return; }
  try { await fn(); results.push(['PASS', name]); }
  catch (e) {
    results.push(['FAIL', name + ' :: ' + String(e.message).split('\n').slice(0, 3).join(' | ').slice(0, 400)]);
    failures += 1;
    try { await livePage.screenshot({ path: `screenshots/e2e-logos-fail-${failures}.png`, fullPage: true }); } catch {}
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

(async () => {
  const browser = await engine.launch({ headless: true });
  const ids = { companies: [], contacts: [], opportunities: [] };
  try {
    const [logo] = await rest('/companies', 'POST', { name: 'ZZ Logo Co', website: 'https://www.zz-logo-test.com/about', owner_id: 1 });
    const [bare] = await rest('/companies', 'POST', { name: 'ZZ Bare Co', owner_id: 1 });
    const [missing] = await rest('/companies', 'POST', { name: 'ZZ Missing Co', website: 'zz-missing.com', owner_id: 1 });
    const [opp] = await rest('/opportunities', 'POST', { name: 'ZZ Logo Deal', company_id: logo.id, owner_id: 1 });
    const [contact] = await rest('/contacts', 'POST', { first_name: 'Zita', last_name: 'Zzlogo', company_id: logo.id, owner_id: 1 });
    ids.companies.push(logo.id, bare.id, missing.id);
    ids.opportunities.push(opp.id);
    ids.contacts.push(contact.id);

    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const requested = [];
    await context.route('https://img.logo.dev/**', (route) => {
      const url = route.request().url();
      requested.push(url);
      if (url.includes('zz-missing.com')) return route.fulfill({ status: 404, body: 'not found' });
      return route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
    });
    const page = await context.newPage();
    livePage = page;
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    const go = async (path) => { await page.goto(BASE + path, { waitUntil: 'networkidle' }); };
    const logoImg = (scope) => scope.locator('img[src^="https://img.logo.dev/zz-logo-test.com"]');
    const rowOf = (text) => page.getByRole('row').filter({ hasText: text });

    await go('/companies');
    withToken = (await logoImg(rowOf('ZZ Logo Co')).count()) > 0;
    console.log(`INFO  server has a Logo.dev key: ${withToken}`);

    await step('every page carries the Logo.dev credit link', async () => {
      for (const path of ['/companies', '/contacts', '/opportunities', '/settings']) {
        await go(path);
        const link = page.getByRole('link', { name: 'Logos provided by Logo.dev' });
        await link.waitFor();
        assert((await link.getAttribute('href')) === 'https://logo.dev', 'wrong credit address on ' + path);
      }
    });

    await step('a company without a website shows the letter, never a broken image', async () => {
      await go('/companies');
      const row = rowOf('ZZ Bare Co');
      assert((await row.locator('img').count()) === 0, 'an image is shown');
      await row.getByText('Z', { exact: true }).waitFor();
    });

    await step('the logo of the company list is requested by domain, twice the size, without a referrer', async () => {
      await go('/companies');
      const img = logoImg(rowOf('ZZ Logo Co')).first();
      await img.waitFor();
      const src = await img.getAttribute('src');
      assert(src.includes('size=48') && src.includes('format=png') && src.includes('fallback=404'), 'unexpected address ' + src);
      assert((await img.getAttribute('width')) === '24' && (await img.getAttribute('alt')) === '', 'size or alt wrong');
      assert((await img.getAttribute('referrerpolicy')) === 'no-referrer', 'referrer policy missing');
    }, true);

    await step('a 404 from the service falls back to the letter', async () => {
      await go('/companies');
      const row = rowOf('ZZ Missing Co');
      await row.getByText('Z', { exact: true }).waitFor();
      assert((await row.locator('img').count()) === 0, 'broken image still shown');
    }, true);

    await step('opportunity list, board card and contact list show the logo', async () => {
      await go('/opportunities?stage=new&owner=all');
      await logoImg(rowOf('ZZ Logo Deal')).first().waitFor();
      await go('/opportunities?view=board&owner=all');
      await logoImg(page.getByRole('listitem').filter({ hasText: 'ZZ Logo Deal' })).first().waitFor();
      await go('/contacts?owner=1');
      await logoImg(rowOf('Zzlogo')).first().waitFor();
    }, true);

    await step('company page header is 40 pixels, opportunity and contact pages show the company logo', async () => {
      await go(`/companies/${logo.id}`);
      await page.getByRole('heading', { name: 'ZZ Logo Co' }).waitFor();
      const header = page.locator('img[width="40"][src^="https://img.logo.dev/zz-logo-test.com"]').first();
      await header.waitFor();
      assert((await header.getAttribute('height')) === '40' && (await header.getAttribute('src')).includes('size=80'), 'header logo is not 40 pixels');
      await go(`/opportunities/${opp.id}`);
      await logoImg(page.locator('main, body')).first().waitFor();
      await go(`/contacts/${contact.id}`);
      await logoImg(page.locator('main, body')).first().waitFor();
    }, true);

    await step('the company field of the new opportunity dialog shows logos', async () => {
      await go('/opportunities');
      await page.getByRole('button', { name: 'Add opportunity' }).click();
      await page.getByRole('dialog').getByRole('combobox', { name: 'Company' }).click();
      await logoImg(page.getByRole('option', { name: /ZZ Logo Co/ })).first().waitFor();
      await page.getByRole('option', { name: /ZZ Logo Co/ }).click();
      await logoImg(page.getByRole('dialog').getByRole('combobox', { name: 'Company' })).first().waitFor();
    }, true);

    await step('company suggestions while typing a name show logos', async () => {
      await go('/companies');
      await page.getByRole('button', { name: 'Add company' }).click();
      await page.getByRole('dialog').getByLabel('Name', { exact: false }).first().fill('ZZ Logo');
      await logoImg(page.getByRole('dialog')).first().waitFor();
    }, true);

    await step('search results show the logo of the company, and of the company of a deal or contact', async () => {
      await go('/companies');
      await page.getByRole('searchbox', { name: 'Search' }).fill('zz logo');
      const panel = page.getByRole('search');
      await panel.getByRole('region', { name: 'Companies' }).waitFor();
      await logoImg(panel.getByRole('region', { name: 'Companies' })).first().waitFor();
      await logoImg(panel.getByRole('region', { name: 'Opportunities' })).first().waitFor();
      await logoImg(panel.getByRole('region', { name: 'Contacts' })).first().waitFor();
    }, true);

    await step('changing the website changes the logo', async () => {
      await rest(`/companies?id=eq.${logo.id}`, 'PATCH', { website: 'zz-logo-other.com' });
      await go('/companies');
      await rowOf('ZZ Logo Co').locator('img[src^="https://img.logo.dev/zz-logo-other.com"]').first().waitFor();
    }, true);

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
  const ran = results.filter(([s]) => s !== 'SKIP').length;
  console.log(`\n${ran - failures} passed, ${failures} failed, ${results.length - ran} skipped`);
  process.exit(failures ? 1 : 0);
})();

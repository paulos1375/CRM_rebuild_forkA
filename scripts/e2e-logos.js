// End-to-end test of company logos. The credit link and the letter fallback always run. The rest
// needs the app to run with a LOGO_DEV_API_KEY and with LOGO_DEV_BASE_URL pointing at the fake logo
// service this script starts on port 4010, otherwise it is skipped and says so. It checks the app's
// logo route (one request to the service, then served from the cache, 404 for "no logo", no
// caching of a failure, bad requests refused), that browsers never contact Logo.dev and never see
// the key, and the logo in the company, opportunity and contact lists, on the board, on the record
// pages, in the dialogs and in search, and that a domain which belongs to no company is refused.
//
// To run it against a production build on another port:
//   LOGO_DEV_API_KEY=pk_test npm run build
//   LOGO_DEV_API_KEY=pk_test LOGO_DEV_BASE_URL=http://localhost:4010 npx next start -p 3001
//   BASE_URL=http://localhost:3001 node .claude/skills/playwright-skill/run.js scripts/e2e-logos.js
//
// Every record it creates is named "ZZ" and removed at the end.
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-logos.js
const http = require('http');
const { chromium, webkit } = require('playwright');
const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL + '/rest/v1';
const KEY = process.env.SUPABASE_SECRET_KEY;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

// A fake Logo.dev. Every request is counted by domain, so the cache can be seen working.
const hits = {};
const fake = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const domain = decodeURIComponent(url.pathname.slice(1));
  hits[domain] = (hits[domain] || 0) + 1;
  const bySize = `${domain}@${url.searchParams.get('size')}`;
  hits[bySize] = (hits[bySize] || 0) + 1;
  if (domain.startsWith('zz-missing')) { res.writeHead(404); return res.end(); }
  if (domain.startsWith('zz-broken')) { res.writeHead(500); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'image/png' });
  res.end(PNG);
});
const STAMP = Date.now();
const D = { logo: `zz-logo-${STAMP}.com`, other: `zz-logo-other-${STAMP}.com`, missing: `zz-missing-${STAMP}.com`, broken: `zz-broken-${STAMP}.com`, probe: `zz-probe-${STAMP}.com` };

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
  if (needsToken && !withToken) { results.push(['SKIP', name + ' (no LOGO_DEV_API_KEY on the server)']); return; }
  try { await fn(); results.push(['PASS', name]); }
  catch (e) {
    results.push(['FAIL', name + ' :: ' + String(e.message).split('\n').slice(0, 3).join(' | ').slice(0, 400)]);
    failures += 1;
    try { await livePage.screenshot({ path: `screenshots/e2e-logos-fail-${failures}.png`, fullPage: true }); } catch {}
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

(async () => {
  await new Promise((resolve) => fake.listen(4010, resolve));
  const browser = await engine.launch({ headless: true });
  const ids = { companies: [], contacts: [], opportunities: [] };
  try {
    const [logo] = await rest('/companies', 'POST', { name: 'ZZ Logo Co', website: `https://www.${D.logo}/about`, owner_id: 1 });
    const [bare] = await rest('/companies', 'POST', { name: 'ZZ Bare Co', owner_id: 1 });
    const [missing] = await rest('/companies', 'POST', { name: 'ZZ Missing Co', website: D.missing, owner_id: 1 });
    const [opp] = await rest('/opportunities', 'POST', { name: 'ZZ Logo Deal', company_id: logo.id, owner_id: 1 });
    const [contact] = await rest('/contacts', 'POST', { first_name: 'Zita', last_name: 'Zzlogo', company_id: logo.id, owner_id: 1 });
    const extra = [];
    for (const [name, domain] of [['ZZ Probe Co', D.probe], ['ZZ Other Co', D.other], ['ZZ Broken Co', D.broken]]) {
      const [c] = await rest('/companies', 'POST', { name, website: domain, owner_id: 1 });
      extra.push(c.id);
    }
    ids.companies.push(logo.id, bare.id, missing.id, ...extra);
    ids.opportunities.push(opp.id);
    ids.contacts.push(contact.id);

    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    livePage = page;
    const errors = [];
    const outside = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    page.on('request', (r) => { if (!r.url().startsWith(BASE) && !r.url().startsWith('data:')) outside.push(r.url()); });
    const go = async (path) => { await page.goto(BASE + path, { waitUntil: 'networkidle' }); };
    const logoImg = (scope, domain = D.logo) => scope.locator(`img[src^="/logo/${domain}"]`);
    const rowOf = (text) => page.getByRole('row').filter({ hasText: text });

    // The app has logos on when a company with a website gets an image, and the server talks to the fake service.
    await go('/companies');
    const enabled = (await logoImg(rowOf('ZZ Logo Co')).count()) > 0;
    const probe = await fetch(`${BASE}/logo/${D.probe}?size=48`);
    const pointedAtFake = (hits[D.probe] || 0) === 1 && probe.status === 200;
    withToken = enabled && pointedAtFake;
    console.log(`INFO  logos on: ${enabled}, server pointed at the fake service: ${pointedAtFake}`);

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

    await step('the route fetches a logo once, then serves it from the cache for a month', async () => {
      const first = await fetch(`${BASE}/logo/${D.other}?size=80`);
      const second = await fetch(`${BASE}/logo/${D.other}?size=80`);
      assert(first.status === 200 && second.status === 200, `status ${first.status}/${second.status}`);
      assert(first.headers.get('content-type') === 'image/png', 'not a PNG');
      assert(/max-age=2592000/.test(first.headers.get('cache-control') || ''), 'not cached for 30 days: ' + first.headers.get('cache-control'));
      assert(first.headers.get('x-content-type-options') === 'nosniff', 'nosniff missing');
      assert(hits[`${D.other}@80`] === 1, `the service was asked ${hits[`${D.other}@80`]} times for this size`);
    }, true);

    await step('"no logo" is a cached 404 for a day', async () => {
      const first = await fetch(`${BASE}/logo/${D.missing}?size=80`);
      const second = await fetch(`${BASE}/logo/${D.missing}?size=80`);
      assert(first.status === 404 && second.status === 404, `status ${first.status}/${second.status}`);
      assert(/max-age=86400/.test(first.headers.get('cache-control') || ''), 'wrong cache time');
      assert(hits[`${D.missing}@80`] === 1, `the service was asked ${hits[`${D.missing}@80`]} times for this size`);
    }, true);

    await step('a failing service gives 502 and is not cached', async () => {
      const first = await fetch(`${BASE}/logo/${D.broken}?size=80`);
      const second = await fetch(`${BASE}/logo/${D.broken}?size=80`);
      assert(first.status === 502 && second.status === 502, `status ${first.status}/${second.status}`);
      assert(first.headers.get('cache-control') === 'no-store', 'a failure may be cached');
      assert(hits[`${D.broken}@80`] === 2, `the service was asked ${hits[`${D.broken}@80`]} times for this size, expected 2`);
    }, true);

    await step('a domain that belongs to no company is refused without asking the service', async () => {
      const unknown = `zz-unknown-${STAMP}.com`;
      const r = await fetch(`${BASE}/logo/${unknown}?size=48`);
      assert(r.status === 404, 'status ' + r.status);
      assert(hits[unknown] === undefined, 'the service was asked about a domain nobody owns');
    }, true);

    await step('bad requests are refused without asking the service', async () => {
      const before = JSON.stringify(hits);
      for (const path of ['/logo/not_a_domain?size=48', '/logo/WWW.Acme.com?size=48', '/logo/acme.com?size=999', '/logo/acme.com', '/logo/localhost?size=48', '/logo/192.168.0.1?size=48']) {
        const r = await fetch(BASE + path);
        assert(r.status === 400, `${path} gave ${r.status}`);
      }
      assert(JSON.stringify(hits) === before, 'the service was asked for a refused request');
    }, true);

    await step('the list shows the logo from the app, at twice the size, with no alt text', async () => {
      await go('/companies');
      const img = logoImg(rowOf('ZZ Logo Co')).first();
      await img.waitFor();
      const src = await img.getAttribute('src');
      assert(src === `/logo/${D.logo}?size=48`, 'unexpected address ' + src);
      assert((await img.getAttribute('width')) === '24' && (await img.getAttribute('alt')) === '', 'size or alt wrong');
    }, true);

    await step('a 404 from the app falls back to the letter', async () => {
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
      const header = page.locator(`img[width="40"][src^="/logo/${D.logo}"]`).first();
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
      await rest(`/companies?id=eq.${logo.id}`, 'PATCH', { website: D.other });
      await go('/companies');
      await logoImg(rowOf('ZZ Logo Co'), D.other).first().waitFor();
    }, true);

    await step('browsers never contact Logo.dev, and the key is not in the page', async () => {
      assert(!outside.some((u) => u.includes('logo.dev')), 'a browser request went to Logo.dev: ' + outside.filter((u) => u.includes('logo.dev')).join(', '));
      const html = await (await fetch(`${BASE}/companies`)).text();
      assert(!html.includes('pk_test') && !/token=/.test(html), 'the key or a token address is in the page');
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
    fake.close();
  }
  for (const [s, n] of results) console.log(s + '  ' + n);
  const ran = results.filter(([s]) => s !== 'SKIP').length;
  console.log(`\n${ran - failures} passed, ${failures} failed, ${results.length - ran} skipped`);
  process.exit(failures ? 1 : 0);
})();

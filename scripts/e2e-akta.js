// End-to-end test of the AKTA profile (spec/13) against a fake akta.pro on this machine. No real credits are ever spent:
// the first step checks that the dev server talks to the fake, and stops everything when it does not.
//
// It needs the migration akta_profile applied, the Supabase variables in .env.local, and a dev server started with the
// fake's address and key (they win over anything in .env.local):
//
//   AKTA_API_KEY=fake-key AKTA_BASE_URL=http://localhost:4011/api CRON_SECRET=e2e-secret npm run dev
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-akta.js
//
// The monthly limit is read from AKTA_MONTHLY_CREDIT_LIMIT in this shell (95 when not set); give the dev server the same
// value. The test adds a filler request to the log to use up the month, and removes it again. It creates its own scratch
// companies (ZZ) and removes them, their profiles and their requests at the end. The Industry list keeps the industries
// of the fake profiles (they are removed too).
//
// BROWSER=webkit runs it in Safari's engine.
const { engine, BASE, rest, assert, createReport, run, gotoSettled } = require('./lib/e2e-helpers');
const { startFakeAkta } = require('./lib/fake-akta');

const report = createReport('e2e-akta');
const { step } = report;
const LIMIT = Number(process.env.AKTA_MONTHLY_CREDIT_LIMIT) > 0 ? Number(process.env.AKTA_MONTHLY_CREDIT_LIMIT) : 95;
const SECTIONS = ['akta_firmographic', 'akta_business_model', 'akta_company_assessment', 'akta_industry', 'akta_location', 'akta_technology'];

run(async () => {
  const fake = await startFakeAkta(4011);
  const companyIds = [];
  const industryCodes = ['HDABAAAD', 'HDAEAHAF', 'CNSAAAAA'];
  const browser = await engine.launch({ headless: true });
  try {
    const make = async (name, fields = {}) => {
      const [c] = await rest('/companies', 'POST', { name, owner_id: 1, relationship: 'prospect', ...fields });
      companyIds.push(c.id);
      return c;
    };
    const profileRows = async (id) => (await Promise.all(SECTIONS.map((t) => rest(`/${t}?company_id=eq.${id}&select=company_id`)))).flat().length;
    const requestsOf = (id) => rest(`/akta_requests?company_id=eq.${id}&select=id,status,credits,requested_by&order=id.asc`);
    const companyOf = async (id) => (await rest(`/companies?id=eq.${id}&select=*`))[0];
    const entriesOf = (id) => rest(`/timeline_entries?company_id=eq.${id}&entry_type=eq.akta_profile&select=detail,actor_id&order=id.asc`);
    const monthStart = () => {
      const d = new Date();
      // Close enough for the filler: the real window is the Amsterdam month, and the filler is made "now".
      return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
    };
    // The credits of this month that are not the test's own: its own requests are forgotten first, so the room under the
    // limit does not depend on how many steps ran before, and the real fetches of the month are counted as they are.
    const usedWithoutMine = async () => {
      if (companyIds.length > 0) await rest(`/akta_requests?company_id=in.(${companyIds.join(',')})`, 'DELETE');
      return usedThisMonth();
    };
    const usedThisMonth = async () => (await rest(`/akta_requests?status=in.(running,done)&requested_at=gte.${monthStart()}&select=credits`)).reduce((sum, r) => sum + Number(r.credits), 0);

    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    report.watch(page);
    const errors = [];
    page.on('pageerror', (e) => {
      if (String(e.stack || '').includes('flushComponentPerformance')) return;
      if (/Load failed|__nextjs_original-stack-frames/.test(String(e))) return;
      errors.push(String(e).slice(0, 160));
    });
    const dialog = () => page.getByRole('dialog');
    const until = async (read, ok, msg, tries = 80) => {
      for (let i = 0; i < tries; i++) { const v = await read(); if (ok(v)) return v; await page.waitForTimeout(150); }
      throw new Error(msg);
    };
    const open = (id) => gotoSettled(page, `${BASE}/companies/${id}`);
    const openDialog = async (id, onPage = page) => {
      await gotoSettled(onPage, `${BASE}/companies/${id}`);
      await onPage.getByRole('button', { name: 'AKTA Profile', exact: true }).click();
      await onPage.getByRole('dialog').waitFor();
    };

    const canva = await make('ZZ Akta Canva', { website: 'https://www.canva.com' });

    await step('the dev server talks to the fake akta.pro (a free lookup reaches it), or the test stops here', async () => {
      await openDialog(canva.id);
      await dialog().getByText('Is this the company?').waitFor();
      if (fake.searchCalls().length === 0) {
        console.log('STOP  The dev server does not use the fake akta.pro. Nothing was requested that costs credits.');
        throw new Error('the dev server is not pointed at the fake akta.pro (AKTA_BASE_URL)');
      }
    });
    if (report.current() && fake.searchCalls().length === 0) return;

    await step('the dialog looks the company up by its domain for free and spends nothing before the user confirms', async () => {
      const search = fake.searchCalls();
      assert(search.length === 1 && search[0].query.query === 'canva.com' && search[0].hasKey, `search was ${JSON.stringify(search)}`);
      assert(fake.enrichmentCalls().length === 0, 'a paid request was sent before the confirmation');
      await dialog().getByText('Canva', { exact: true }).waitFor();
      await dialog().getByText('Visual Design Software', { exact: false }).waitFor();
      await dialog().getByText(/about 9\.5 credits/).waitFor();
      await dialog().getByText(new RegExp(`of ${LIMIT} credits used this month`)).waitFor();
    });

    await step('saying "No, this is not the company" closes the dialog and costs nothing', async () => {
      await dialog().getByRole('button', { name: 'No, this is not the company' }).click();
      await dialog().waitFor({ state: 'detached' });
      assert(fake.enrichmentCalls().length === 0 && (await requestsOf(canva.id)).length === 0 && (await profileRows(canva.id)) === 0, 'something was spent or stored');
    });

    await step('confirming asks akta.pro by its own id for the six sections, stores the profile and shows the card', async () => {
      fake.reset();
      await openDialog(canva.id);
      await dialog().getByRole('button', { name: 'Yes, get the profile' }).click();
      await dialog().waitFor({ state: 'detached', timeout: 60000 });
      const paid = fake.enrichmentCalls();
      assert(paid.length === 1 && paid[0].query.company === 'FAKE-CANVA' && paid[0].hasKey, `paid calls: ${JSON.stringify(paid)}`);
      assert(paid[0].query.sections === 'firmographic,business_model,company_assessment,industry,location,technology', `sections: ${paid[0].query.sections}`);
      assert((await profileRows(canva.id)) === 6, 'not six records');
      const [req] = await requestsOf(canva.id);
      assert(req.status === 'done' && Number(req.credits) === 9.5, `request ${JSON.stringify(req)}`);
      await page.getByText('AKTA profile', { exact: true }).first().waitFor();
      for (const block of ['Firmographic', 'Business model', 'Company assessment', 'Industry', 'Location', 'Technology']) await page.getByRole('heading', { name: block, level: 3 }).waitFor();
      await page.getByText(/From akta\.pro, fetched .*can be wrong/).waitFor();
      assert((await page.getByRole('button', { name: 'AKTA Profile', exact: true }).count()) === 0, 'the button is still there');
    });

    await step('only empty fields were filled, the timeline says what, and the industries joined the list', async () => {
      const c = await companyOf(canva.id);
      assert(c.website === 'https://www.canva.com', `the website was overwritten: ${c.website}`);
      assert(c.size === '1000_plus' && c.city === 'Sydney' && c.country === 'Australia', `copied: ${c.size} ${c.city} ${c.country}`);
      assert(c.industry === 'Managed Application Platforms (App PaaS & Runtime Services)', `industry: ${c.industry}`);
      const [entry] = await entriesOf(canva.id);
      assert(entry.actor_id === 1 && /AKTA profile fetched from akta\.pro\. 9\.5 credits\. Filled in: size 1000_plus, industry, city, country/.test(entry.detail), `entry: ${entry.detail}`);
      const list = await rest(`/industries?code=in.(${industryCodes.join(',')})&select=code,label`);
      assert(list.length === 2, `industries added: ${JSON.stringify(list)}`);
    });

    await step('the card shows three items with "Show all", sources that open in a new tab, and read-only content', async () => {
      const assessment = page.getByRole('region', { name: 'Company assessment' }).or(page.locator('section[aria-labelledby="akta-company_assessment"]'));
      await assessment.getByText('Fourth strength').waitFor({ state: 'detached' }).catch(() => {});
      assert((await assessment.getByText('Fourth strength').count()) === 0, 'the fourth strength shows before Show all');
      await assessment.getByRole('button', { name: 'Show all 4' }).click();
      await assessment.getByText('Fourth strength').waitFor();
      const link = assessment.getByRole('link', { name: 'Source 1' }).first();
      assert((await link.getAttribute('target')) === '_blank' && /noopener/.test((await link.getAttribute('rel')) || ''), 'source link attributes');
      assert((await page.locator('section[aria-labelledby^="akta-"] input, section[aria-labelledby^="akta-"] textarea').count()) === 0, 'the card has inputs');
    });

    await step('the industry field suggests the Industry list', async () => {
      const other = await make('ZZ Akta Plain');
      await open(other.id);
      await page.locator('dt', { hasText: 'Industry' }).locator('xpath=following-sibling::dd').getByRole('button').click();
      // The suggestions are loaded when the field appears.
      const options = await until(
        () => page.locator('#industry-options option').evaluateAll((els) => els.map((e) => e.getAttribute('value'))),
        (list) => list.includes('Managed Application Platforms (App PaaS & Runtime Services)'),
        'the list lacks the akta.pro industry',
      );
      assert(options.length >= 2, 'too few suggestions');
    });

    await step('a new industry typed on a company joins the list, so everybody can pick it', async () => {
      const [c] = await rest(`/companies?name=eq.ZZ%20Akta%20Plain&select=id`);
      await rest(`/companies?id=eq.${c.id}`, 'PATCH', { industry: null });
      await open(c.id);
      await page.locator('dt', { hasText: 'Industry' }).locator('xpath=following-sibling::dd').getByRole('button').click();
      await page.getByLabel('Industry').fill('ZZ Typed Industry');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await until(() => rest('/industries?label=eq.ZZ%20Typed%20Industry&select=id,code'), (r) => r.length === 1 && r[0].code === null, 'the typed industry was not added without a code');
    });

    await step('a small answer with missing parts: typed values stay, a missing block says "Not available"', async () => {
      const small = await make('ZZ Akta Small', { website: 'small.example', size: '51_200' });
      await openDialog(small.id);
      await dialog().getByRole('button', { name: 'Yes, get the profile' }).click();
      await dialog().waitFor({ state: 'detached', timeout: 60000 });
      const c = await companyOf(small.id);
      assert(c.size === '51_200', `a typed size was overwritten: ${c.size}`);
      assert(c.city === 'Amsterdam' && c.country === 'Netherlands' && c.industry === 'IT Consulting', `copied: ${c.city} ${c.country} ${c.industry}`);
      await page.locator('section[aria-labelledby="akta-business_model"]').getByText('Not available').waitFor();
    });

    await step('two matches are shown as candidates, and the paid request uses the one that was picked', async () => {
      const two = await make('ZZ Akta Two', { website: 'https://two.example' });
      fake.reset();
      await openDialog(two.id);
      await dialog().getByText('Which company is it?').waitFor();
      assert((await dialog().getByRole('radio').count()) === 2, 'two candidates expected');
      assert(await dialog().getByRole('button', { name: 'Yes, get the profile' }).isDisabled(), 'confirm should wait for a choice');
      await dialog().getByText('Two Example Holding').click();
      await dialog().getByRole('button', { name: 'Yes, get the profile' }).click();
      await dialog().waitFor({ state: 'detached', timeout: 60000 });
      assert(fake.enrichmentCalls().length === 1 && fake.enrichmentCalls()[0].query.company === 'FAKE-TWO-B', 'the wrong company was asked for');
    });

    await step('without a website the dialog asks for one or offers a search by name, and "None of these" costs nothing', async () => {
      const bare = await make('ZZ Canvas');
      fake.reset();
      await openDialog(bare.id);
      await dialog().getByText(/A website gives a reliable match/).waitFor();
      assert(fake.searchCalls().length === 0, 'a search was sent without a website, before the user chose');
      await dialog().getByRole('button', { name: 'Search by name instead' }).click();
      await dialog().getByText('Which company is it?').waitFor();
      assert((await dialog().getByRole('radio').count()) === 3 && fake.searchCalls()[0].query.query.toLowerCase() === 'zz canvas', 'three candidates by name expected');
      await dialog().getByRole('button', { name: 'None of these' }).click();
      await dialog().waitFor({ state: 'detached' });
      assert(fake.enrichmentCalls().length === 0 && (await profileRows(bare.id)) === 0, 'something was spent');
      // Adding the website instead.
      await openDialog(bare.id);
      await dialog().getByLabel('Website').fill('canva.com');
      await dialog().getByRole('button', { name: 'Save the website and look up' }).click();
      await dialog().getByText('Is this the company?').waitFor();
      assert((await companyOf(bare.id)).website === 'canva.com', 'the website was not saved on the company');
      assert(fake.searchCalls().at(-1).query.query === 'canva.com', 'the lookup did not use the new domain');
      await dialog().getByRole('button', { name: 'No, this is not the company' }).click();
    });

    await step('akta.pro has no such company: the dialog says so and nothing is stored', async () => {
      const none = await make('ZZ Akta Nothing', { website: 'nothing.example' });
      await openDialog(none.id);
      await dialog().getByText('akta.pro has no information on this company.').waitFor();
      await dialog().getByRole('button', { name: 'Close', exact: true }).last().click();
      assert((await requestsOf(none.id)).length === 0 && (await profileRows(none.id)) === 0, 'something was stored');
    });

    await step('a failing paid request is retried, then reported; nothing is stored, no credits count, and the button stays', async () => {
      const down = await make('ZZ Akta Down', { website: 'canva.com' });
      fake.reset();
      fake.failEnrichment(4, 503);
      await openDialog(down.id);
      await dialog().getByRole('button', { name: 'Yes, get the profile' }).click();
      await dialog().getByText(/could not be fetched/).waitFor({ timeout: 60000 });
      assert(fake.enrichmentCalls().length === 4, `expected 4 tries, got ${fake.enrichmentCalls().length}`);
      const [req] = await requestsOf(down.id);
      assert(req.status === 'failed' && Number(req.credits) === 0, `request ${JSON.stringify(req)}`);
      assert((await profileRows(down.id)) === 0 && (await entriesOf(down.id)).length === 0, 'a failed request stored something');
      await dialog().getByRole('button', { name: 'Yes, get the profile' }).waitFor();
      await dialog().getByRole('button', { name: 'No, this is not the company' }).click();
      await dialog().waitFor({ state: 'detached' });
      await page.getByRole('button', { name: 'AKTA Profile', exact: true }).waitFor();
    });

    await step('trying again after a failure works and counts the credits once', async () => {
      const [down] = await rest(`/companies?name=eq.ZZ%20Akta%20Down&select=id`);
      fake.reset();
      await openDialog(down.id);
      await dialog().getByRole('button', { name: 'Yes, get the profile' }).click();
      await dialog().waitFor({ state: 'detached', timeout: 60000 });
      const requests = await requestsOf(down.id);
      assert(requests.length === 2 && requests[0].status === 'failed' && requests[1].status === 'done', `requests ${JSON.stringify(requests)}`);
    });

    await step('the lookup limit of akta.pro (429) is reported without sending anything that costs credits', async () => {
      const limited = await make('ZZ Akta Limited', { website: 'ratelimit.example' });
      fake.reset();
      await openDialog(limited.id);
      await dialog().getByText(/limit of company searches/).waitFor({ timeout: 60000 });
      assert(fake.enrichmentCalls().length === 0, 'a paid request was sent');
    });

    await step('removing the profile asks first, deletes the six records and keeps the log, the copied values and the industries', async () => {
      const [down] = await rest(`/companies?name=eq.ZZ%20Akta%20Down&select=id`);
      const logBefore = await requestsOf(down.id);
      const industriesBefore = (await rest('/industries?select=id')).length;
      const before = await companyOf(down.id);
      await open(down.id);
      await page.getByRole('button', { name: 'Remove AKTA profile' }).click();
      await dialog().getByText(/uses about 9\.5 credits/).waitFor();
      await dialog().getByRole('button', { name: 'Cancel' }).click();
      await dialog().waitFor({ state: 'detached' });
      assert((await profileRows(down.id)) === 6, 'cancel removed the profile');
      await page.getByRole('button', { name: 'Remove AKTA profile' }).click();
      await dialog().getByRole('button', { name: 'Remove AKTA profile' }).click();
      await until(() => profileRows(down.id), (n) => n === 0, 'the profile was not removed');
      await page.getByRole('button', { name: 'AKTA Profile', exact: true }).waitFor();
      assert((await requestsOf(down.id)).length === logBefore.length, 'the request log changed');
      assert(JSON.stringify(await companyOf(down.id)) === JSON.stringify(before), 'the copied values changed');
      assert((await rest('/industries?select=id')).length === industriesBefore, 'industries were removed');
      const entries = await entriesOf(down.id);
      assert(entries.at(-1).detail === 'AKTA profile removed', `entry: ${entries.at(-1).detail}`);
    });

    await step('the monthly limit: a request that would pass it is refused with the count and the reset date, and nothing is sent', async () => {
      const used = await usedWithoutMine();
      const filler = Math.max(0, Math.round((LIMIT - used - 9.5 + 4) * 10) / 10); // leaves room for less than one request
      const holder = await make('ZZ Akta Filler');
      const [row] = await rest('/akta_requests', 'POST', { company_id: holder.id, requested_by: 1, credits: filler, status: 'done' });
      const target = await make('ZZ Akta Over', { website: 'canva.com' });
      fake.reset();
      await openDialog(target.id);
      await dialog().getByText(/The monthly akta\.pro limit is reached \(.* of .* credits\)\. It resets on 1 /).waitFor();
      assert(await dialog().getByRole('button', { name: 'Yes, get the profile' }).isDisabled(), 'confirm should be disabled');
      assert(fake.enrichmentCalls().length === 0 && (await requestsOf(target.id)).length === 0, 'something was sent or logged');
      await rest(`/akta_requests?id=eq.${row.id}`, 'DELETE');
      await dialog().getByRole('button', { name: 'No, this is not the company' }).click();
    });

    const raceUsed = await usedWithoutMine();
    // Two requests must fit and a third must not, so the month needs room for 19 credits and a little less than 28.5.
    if (LIMIT - raceUsed < 23) report.skip('several requests at the same moment cannot pass the limit together (the real credits of this month leave too little room under the limit of ' + LIMIT + ')');
    else await step('several requests at the same moment cannot pass the limit together', async () => {
      const used = raceUsed;
      const filler = Math.max(0, Math.round((LIMIT - used - 19 - 4) * 10) / 10); // room for two requests, not three
      const holder = await make('ZZ Akta Filler Two');
      const [row] = await rest('/akta_requests', 'POST', { company_id: holder.id, requested_by: 1, credits: filler, status: 'done' });
      const racers = await Promise.all([make('ZZ Akta Race A', { website: 'canva.com' }), make('ZZ Akta Race B', { website: 'canva.com' }), make('ZZ Akta Race C', { website: 'canva.com' })]);
      fake.reset();
      fake.delayEnrichment(2500);
      const pages = await Promise.all(racers.map(() => context.newPage()));
      for (let i = 0; i < 3; i++) await openDialog(racers[i].id, pages[i]);
      try {
        // Wait until every dialog has finished its (free) lookup, so the three clicks that follow are really at the same moment.
        await Promise.all(pages.map((p) => p.getByRole('dialog').getByRole('button', { name: 'Yes, get the profile' }).waitFor({ timeout: 90000 })));
        await Promise.all(pages.map((p) => p.getByRole('dialog').getByRole('button', { name: 'Yes, get the profile' }).click()));
      } catch (e) {
        // Show what each page looked like, to find out why a button was not there.
        for (let i = 0; i < pages.length; i++) await pages[i].screenshot({ path: `screenshots/e2e-akta-race-${i}.png` }).catch(() => {});
        throw e;
      }
      // A request refused by the limit is never logged, so only the two that fit have a row.
      await until(async () => (await Promise.all(racers.map((r) => requestsOf(r.id)))).flat().filter((r) => r.status === 'done').length, (n) => n >= 2, 'the requests did not finish', 300);
      await page.waitForTimeout(3000);
      const all = (await Promise.all(racers.map((r) => requestsOf(r.id)))).flat();
      const done = all.filter((r) => r.status === 'done').length;
      assert(all.every((r) => r.status === 'done') && done === 2, `expected exactly two to succeed, got ${done}: ${JSON.stringify(all)}`);
      assert(fake.enrichmentCalls().length === 2, `akta.pro received ${fake.enrichmentCalls().length} paid requests`);
      await Promise.all(pages.map((p) => p.close()));
      fake.reset();
      await rest(`/akta_requests?id=eq.${row.id}`, 'DELETE');
    });

    await step('an archived company has no AKTA button and cannot remove its profile', async () => {
      const [small] = await rest(`/companies?name=eq.ZZ%20Akta%20Small&select=id`);
      await rest(`/companies?id=eq.${small.id}`, 'PATCH', { archived: true });
      await open(small.id);
      await page.getByText('AKTA profile', { exact: true }).first().waitFor();
      assert((await page.getByRole('button', { name: 'Remove AKTA profile' }).count()) === 0, 'remove is offered for an archived company');
      const [plain] = await rest(`/companies?name=eq.ZZ%20Akta%20Plain&select=id`);
      await rest(`/companies?id=eq.${plain.id}`, 'PATCH', { archived: true });
      await open(plain.id);
      assert((await page.getByRole('button', { name: 'AKTA Profile', exact: true }).count()) === 0, 'the button is offered for an archived company');
      await rest(`/companies?id=in.(${small.id},${plain.id})`, 'PATCH', { archived: false });
    });

    await step('Create and get AKTA profile saves the company first; cancelling leaves it without a profile and without a cost', async () => {
      fake.reset();
      await page.goto(`${BASE}/companies`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Add company' }).click();
      await dialog().getByLabel('Name', { exact: false }).first().fill('ZZ Akta Form');
      await dialog().getByLabel('Website').fill('canva.com');
      await dialog().getByRole('button', { name: 'Create and get AKTA profile' }).click();
      await page.waitForURL(/\/companies\/\d+/);
      const id = Number(page.url().match(/\/companies\/(\d+)/)[1]);
      companyIds.push(id);
      await dialog().getByText('Is this the company?').waitFor();
      await dialog().getByRole('button', { name: 'No, this is not the company' }).click();
      await dialog().waitFor({ state: 'detached' });
      await page.waitForURL((u) => !u.search.includes('akta'));
      assert((await companyOf(id)).name === 'ZZ Akta Form' && (await profileRows(id)) === 0 && fake.enrichmentCalls().length === 0, 'the company, the profile or the cost is not as expected');
      await page.getByRole('button', { name: 'AKTA Profile', exact: true }).waitFor();
    });

    await step('only the domain, the name or akta.pro\'s own id went to akta.pro, and the key is nowhere in the pages', async () => {
      for (const call of fake.calls) {
        const keys = Object.keys(call.query);
        assert(keys.every((k) => ['query', 'company', 'sections'].includes(k)), `unexpected parameters: ${keys}`);
      }
      const html = await page.content();
      assert(!html.includes('fake-key'), 'the key is in the page');
    });

    await step('no page errors', async () => {
      assert(errors.length === 0, errors.join(' | '));
    });
  } catch (e) {
    report.fail('setup or crash', e.message);
  } finally {
    await browser.close();
    await fake.stop();
    try {
      for (const id of companyIds) {
        await rest(`/akta_requests?company_id=eq.${id}`, 'DELETE');
        for (const t of SECTIONS) await rest(`/${t}?company_id=eq.${id}`, 'DELETE');
        await rest(`/timeline_entries?company_id=eq.${id}`, 'DELETE');
        await rest(`/companies?id=eq.${id}`, 'DELETE');
      }
      await rest(`/industries?code=in.(${industryCodes.join(',')})`, 'DELETE');
      await rest('/industries?label=like.ZZ*', 'DELETE');
      const left = (await rest('/companies?name=like.ZZ*&select=id')).length;
      report.info('cleanup done, scratch companies left: ' + left);
    } catch (e) {
      report.fail('cleanup', e.message);
    }
    report.finish();
  }
});

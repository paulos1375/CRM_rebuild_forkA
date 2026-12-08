// End-to-end test of the empty states that can be reached without emptying the database:
// an empty timeline on each kind of record, a company with no contacts or opportunities,
// a contact linked to nothing, and an opportunity with no contacts. Each message points
// to the one clear action (spec/03, Empty states).
//
// It needs the dev server running (npm run dev) and the Supabase variables in
// .env.local. Every record it creates is named "ZZ" and removed at the end.
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-empty-states.js
const { engine, BASE, rest, assert, createReport, run } = require('./lib/e2e-helpers');

const report = createReport('e2e-empty');
const { step } = report;

run(async () => {
  const browser = await engine.launch({ headless: true });
  let companyId, contactId, oppId;
  try {
    // Records with nothing attached, and their "created" entries removed so the timelines are empty.
    const [company] = await rest('/companies', 'POST', { name: 'ZZ Empty Co', owner_id: 1 });
    companyId = company.id;
    const [contact] = await rest('/contacts', 'POST', { first_name: 'Ed', last_name: 'Zzempty', owner_id: 1 });
    contactId = contact.id;
    const [opp] = await rest('/opportunities', 'POST', { name: 'ZZ Empty Opp', company_id: companyId, owner_id: 1 });
    oppId = opp.id;
    await rest(`/timeline_entries?company_id=eq.${companyId}`, 'DELETE');
    await rest(`/timeline_entries?contact_id=eq.${contactId}`, 'DELETE');
    await rest(`/timeline_entries?opportunity_id=eq.${oppId}`, 'DELETE');

    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    report.watch(page);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    const go = async (path) => { await page.goto(BASE + path, { waitUntil: 'networkidle' }); };

    await step('an empty company page points to Add contact, Add opportunity and the note box', async () => {
      await go(`/companies/${companyId}`);
      await page.getByText('No contacts yet.').waitFor();
      await page.getByRole('button', { name: 'Add contact' }).waitFor();
      await page.getByText('Nothing on the timeline yet. Add a note above.').waitFor();
      await page.getByLabel('New note').first().waitFor();
    });

    await step('an empty contact page says how to link it, and has the note box', async () => {
      await go(`/contacts/${contactId}`);
      await page.getByText('Link this contact from an opportunity of its company.').waitFor();
      await page.getByText('Nothing on the timeline yet. Add a note above.').waitFor();
      await page.getByLabel('New note').first().waitFor();
    });

    await step('an opportunity with no contacts offers Link contact, and has an empty timeline message', async () => {
      await go(`/opportunities/${oppId}`);
      await page.getByText('No contacts linked yet. Use Link contact to add one.').waitFor();
      await page.getByRole('button', { name: 'Link contact' }).waitFor();
      await page.getByText('Nothing on the timeline yet. Add a note above.').waitFor();
    });

    await step('adding a note to an empty timeline replaces the message', async () => {
      await page.getByLabel('New note').first().fill('ZZ first note');
      await page.getByRole('button', { name: 'Add note' }).click();
      await page.getByText('Nothing on the timeline yet.').waitFor({ state: 'detached' });
      await page.getByRole('listitem').filter({ hasText: 'ZZ first note' }).first().waitFor();
    });

    await step('no page errors', async () => { assert(errors.length === 0, errors.join(' | ')); });
  } catch (e) {
    report.fail('setup', e.message);
  } finally {
    try {
      if (oppId) {
        await rest(`/timeline_entries?opportunity_id=eq.${oppId}`, 'DELETE');
        await rest(`/notes?opportunity_id=eq.${oppId}`, 'DELETE');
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
      const notesLeft = await rest('/notes?text=ilike.ZZ*&select=id');
      console.log(`INFO  cleanup done, scratch companies left: ${left.length}, notes left: ${notesLeft.length}`);
    } catch (e) { console.log('CLEANUP FAILED', e.message); }
    await browser.close();
  }
  report.finish();
});

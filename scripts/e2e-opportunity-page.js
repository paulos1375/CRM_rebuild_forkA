// End-to-end test of the opportunity page: inline edits, stage gates and the
// missing-fields dialog, next actions, notes and linked contacts.
//
// It needs the dev server running (npm run dev) and the Supabase variables in
// .env.local. It creates its own scratch company, contacts and opportunity, so
// the seed data is never touched, and it removes them at the end.
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-opportunity-page.js
//
// End-to-end test of the opportunity page writes. Uses its own scratch records and removes them at the end.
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
    try { await livePage.screenshot({ path: `screenshots/e2e-fail-${failures}.png`, fullPage: true }); } catch {}
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }
// Waits for something stored by the app, instead of a fixed pause that a busy server can outlast.
async function until(read, ok, msg, ms = 10000) {
  const end = Date.now() + ms;
  for (;;) {
    const value = await read();
    if (ok(value)) return value;
    if (Date.now() > end) throw new Error(msg);
    await new Promise((r) => setTimeout(r, 150));
  }
}

(async () => {
  let companyId, oppId, contactIds = [];
  const browser = await engine.launch({ headless: true });
  try {
    // ---- fixtures
    const [company] = await rest('/companies', 'POST', { name: 'ZZ Test Co', owner_id: 1, relationship: 'prospect' });
    companyId = company.id;
    const contacts = await rest('/contacts', 'POST', [
      { first_name: 'Zed', last_name: 'Alpha', company_id: companyId, owner_id: 1 },
      { first_name: 'Zed', last_name: 'Beta', company_id: companyId, owner_id: 1 },
    ]);
    contactIds = contacts.map((c) => c.id);
    const [opp] = await rest('/opportunities', 'POST', { name: 'ZZ Test Opportunity', company_id: companyId, owner_id: 1, stage: 'new' });
    oppId = opp.id;
    const props = await rest('/propositions?select=id,name&active=eq.true&order=id');

    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    livePage = page;
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    const open = async () => { await page.goto(`${BASE}/opportunities/${oppId}`, { waitUntil: 'networkidle' }); };
    const dbOpp = async () => (await rest(`/opportunities?id=eq.${oppId}&select=*`))[0];
    const timeline = async () => (await rest(`/timeline_entries?opportunity_id=eq.${oppId}&select=entry_type,detail&order=id.asc`));
    const dialog = () => page.getByRole('dialog');
    const choose = async (comboName, optionName) => {
      await page.getByRole('combobox', { name: comboName }).click();
      await page.getByRole('option', { name: optionName, exact: true }).click();
    };

    await open();

    // ---- inline editing
    await step('edit name inline', async () => {
      await page.getByRole('button', { name: 'Edit Name' }).click();
      await page.getByLabel('Name', { exact: true }).fill('ZZ Test Renamed');
      await page.keyboard.press('Enter');
      await page.getByRole('heading', { name: 'ZZ Test Renamed' }).waitFor();
      assert((await dbOpp()).name === 'ZZ Test Renamed', 'name not saved');
    });

    await step('empty name is rejected', async () => {
      await page.getByRole('button', { name: 'Edit Name' }).click();
      await page.getByLabel('Name', { exact: true }).fill('   ');
      await page.keyboard.press('Enter');
      await page.getByRole('alert').filter({ hasText: 'required' }).waitFor();
      await page.getByRole('button', { name: 'Cancel' }).click();
      assert((await dbOpp()).name === 'ZZ Test Renamed', 'name changed despite error');
    });

    await step('edit priority (select)', async () => {
      await page.getByRole('button', { name: 'Edit Priority' }).click();
      await page.getByRole('option', { name: 'High', exact: true }).click();
      await page.waitForFunction(() => document.body.innerText.includes('High'));
      await page.waitForTimeout(1000);
      assert((await dbOpp()).priority === 'high', 'priority not saved');
    });

    await step('edit deal value logs a timeline entry', async () => {
      await page.getByRole('button', { name: 'Edit Deal value' }).click();
      await page.getByLabel('Deal value', { exact: true }).fill('25000');
      await page.keyboard.press('Enter');
      await page.getByText('€25,000').first().waitFor();
      assert(Number((await dbOpp()).deal_value) === 25000, 'deal value not saved');
      assert((await timeline()).some((t) => t.entry_type === 'deal_value_changed' && t.detail === 'Deal value set to €25,000'), 'no deal_value_changed entry');
    });

    await step('negative deal value is rejected', async () => {
      await page.getByRole('button', { name: 'Edit Deal value' }).click();
      await page.getByLabel('Deal value', { exact: true }).fill('-5');
      await page.keyboard.press('Enter');
      await page.getByRole('alert').first().waitFor();
      await page.getByRole('button', { name: 'Cancel' }).click();
      assert(Number((await dbOpp()).deal_value) === 25000, 'deal value changed');
    });

    await step('change owner logs owner_changed', async () => {
      await page.getByRole('button', { name: 'Edit Owner' }).click();
      await page.getByRole('option', { name: 'Daan Jansen', exact: true }).click();
      await page.waitForTimeout(1400);
      assert((await dbOpp()).owner_id === 2, 'owner not saved');
      assert((await timeline()).some((t) => t.entry_type === 'owner_changed' && t.detail === 'Owner changed from Sophie de Vries to Daan Jansen'), 'no owner_changed entry');
    });

    // ---- stage gates
    await step('move New -> Negotiation asks for the 5 gates still missing (deal value is already set); cancel changes nothing', async () => {
      await open();
      await choose('Stage', 'Negotiation');
      await dialog().waitFor();
      for (const label of ['Expected close date', 'Estimated project start date', 'Estimated project end date', 'Win percentage (%)']) {
        await dialog().getByLabel(label, { exact: true }).waitFor();
      }
      assert((await dialog().getByLabel('Deal value (€)').count()) === 0, 'asked for the deal value although it is filled in');
      await dialog().getByText('Propositions').waitFor();
      await dialog().getByRole('button', { name: 'Cancel' }).click();
      await dialog().waitFor({ state: 'detached' });
      assert((await dbOpp()).stage === 'new', 'stage changed after cancel');
    });

    await step('dialog rejects an end date before the start date', async () => {
      await choose('Stage', 'Negotiation');
      await dialog().waitFor();
      await dialog().getByLabel('Expected close date', { exact: true }).fill('2027-06-01');
      await dialog().getByRole('checkbox', { name: props[0].name }).click();
      await dialog().getByLabel('Estimated project start date', { exact: true }).fill('2027-05-01');
      await dialog().getByLabel('Estimated project end date', { exact: true }).fill('2027-04-01');
      await dialog().getByLabel('Win percentage (%)', { exact: true }).fill('60');
      await dialog().getByRole('button', { name: 'Move to Negotiation' }).click();
      await dialog().getByText('end date cannot be before').waitFor();
      assert((await dbOpp()).stage === 'new', 'stage changed on invalid input');
    });

    await step('fixing the dates completes the move (deal value already set, so not asked)', async () => {
      assert((await dialog().getByLabel('Deal value (€)').count()) === 0, 'deal value asked although already filled in');
      await dialog().getByLabel('Estimated project end date', { exact: true }).fill('2027-09-01');
      await dialog().getByRole('button', { name: 'Move to Negotiation' }).click();
      await dialog().waitFor({ state: 'detached' });
      await page.waitForTimeout(1000);
      const o = await dbOpp();
      assert(o.stage === 'negotiation' && o.win_percentage === 60 && o.expected_close_date === '2027-06-01', 'move not stored correctly');
      assert((await timeline()).some((t) => t.entry_type === 'stage_changed' && t.detail === 'Stage changed from New to Negotiation'), 'no stage_changed entry');
      const links = await rest(`/opportunity_propositions?opportunity_id=eq.${oppId}`);
      assert(links.length === 1, 'proposition not stored');
    });

    await step('cannot empty a field the stage requires', async () => {
      await open();
      await page.getByRole('button', { name: 'Edit Expected close date' }).click();
      await page.getByLabel('Expected close date', { exact: true }).fill('');
      await page.keyboard.press('Enter');
      await page.getByRole('alert').filter({ hasText: 'required' }).waitFor();
      await page.getByRole('button', { name: 'Cancel' }).click();
      assert((await dbOpp()).expected_close_date === '2027-06-01', 'required field was cleared');
    });

    await step('close as Won with reason Other needs a note; company becomes Customer', async () => {
      await choose('Stage', 'Won');
      await dialog().waitFor();
      assert((await dialog().getByLabel('Win percentage (%)').count()) === 0, 'asked for a field already filled in');
      await dialog().getByRole('combobox', { name: 'Closing reason' }).click();
      await page.getByRole('option', { name: 'Other', exact: true }).click();
      await dialog().getByLabel('Closing note').waitFor();
      await dialog().getByRole('button', { name: 'Move to Won' }).click();
      await dialog().getByRole('alert').first().waitFor();
      assert((await dbOpp()).stage === 'negotiation', 'closed without a note');
      await dialog().getByLabel('Closing note').fill('Referral from a partner');
      await dialog().getByRole('button', { name: 'Move to Won' }).click();
      await dialog().waitFor({ state: 'detached' });
      await page.waitForTimeout(1000);
      const o = await dbOpp();
      assert(o.stage === 'won' && o.closing_reason === 'other' && o.closed_date, 'won not stored');
      const co = (await rest(`/companies?id=eq.${companyId}&select=relationship`))[0];
      assert(co.relationship === 'customer', 'company not promoted');
      const ce = await rest(`/timeline_entries?company_id=eq.${companyId}&entry_type=eq.relationship_promoted&select=detail`);
      assert(ce.length === 1, 'no relationship_promoted entry on the company');
    });

    await step('reopen clears the closing fields and logs it', async () => {
      await choose('Stage', 'Qualified');
      await page.waitForTimeout(1600);
      const o = await dbOpp();
      assert(o.stage === 'qualified' && o.closing_reason === null && o.closing_note === null && o.closed_date === null, 'closing fields not cleared');
      const tl = await timeline();
      assert(tl.some((t) => t.entry_type === 'reopened' && t.detail.startsWith('Reopened. The earlier outcome was Won, reason: Other (Referral')), 'no reopened entry');
    });

    await step('close as Lost needs only a reason, even from Qualified', async () => {
      await choose('Stage', 'Lost');
      await dialog().waitFor();
      assert((await dialog().getByLabel('Deal value (€)').count()) === 0, 'Lost asked for unrelated fields');
      await dialog().getByRole('combobox', { name: 'Closing reason' }).click();
      await page.getByRole('option', { name: 'Competitor', exact: true }).click();
      await dialog().getByRole('button', { name: 'Move to Lost' }).click();
      await dialog().waitFor({ state: 'detached' });
      await page.waitForTimeout(1000);
      assert((await dbOpp()).stage === 'lost', 'not lost');
    });

    await step('reopen to Qualified again, then back to Negotiation needs nothing', async () => {
      await choose('Stage', 'Qualified');
      await page.waitForTimeout(1400);
      await choose('Stage', 'Negotiation');
      await page.waitForTimeout(1400);
      assert((await dbOpp()).stage === 'negotiation', 'forward move after reopening was blocked');
    });

    // ---- next action
    await step('set next action', async () => {
      await open();
      await page.getByRole('button', { name: 'Set next action' }).click();
      await dialog().getByRole('combobox', { name: 'Type' }).click();
      await page.getByRole('option', { name: 'Send proposal', exact: true }).click();
      await dialog().getByLabel('Due date').fill('2027-01-15');
      await dialog().getByRole('button', { name: 'Save' }).click();
      await dialog().waitFor({ state: 'detached' });
      await page.waitForTimeout(1000);
      const na = await rest(`/next_actions?opportunity_id=eq.${oppId}`);
      assert(na.length === 1 && na[0].type === 'send_proposal', 'next action not stored');
      assert((await timeline()).some((t) => t.detail === 'Next action set: Send proposal, due 15 Jan 2027'), 'no next_action_changed entry');
    });

    await step('type Other needs a note', async () => {
      await page.getByRole('button', { name: 'Change', exact: true }).click();
      await dialog().getByRole('combobox', { name: 'Type' }).click();
      await page.getByRole('option', { name: 'Other', exact: true }).click();
      await dialog().getByRole('button', { name: 'Save' }).click();
      await dialog().getByRole('alert').first().waitFor();
      await dialog().getByLabel('Note').fill('Send the NDA');
      await dialog().getByRole('button', { name: 'Save' }).click();
      await dialog().waitFor({ state: 'detached' });
      await page.waitForTimeout(1000);
      const na = await rest(`/next_actions?opportunity_id=eq.${oppId}`);
      assert(na[0].type === 'other' && na[0].note === 'Send the NDA', 'change not stored');
    });

    await step('complete the next action with an outcome note', async () => {
      await page.getByRole('button', { name: 'Complete', exact: true }).click();
      await dialog().getByLabel('Outcome note').fill('NDA signed');
      await dialog().getByRole('button', { name: 'Complete next action' }).click();
      await dialog().waitFor({ state: 'detached' });
      await page.waitForTimeout(1000);
      assert((await rest(`/next_actions?opportunity_id=eq.${oppId}`)).length === 0, 'next action still there');
      assert((await timeline()).some((t) => t.entry_type === 'next_action_completed' && t.detail === 'Other (Send the NDA) completed. Outcome: NDA signed'), 'no completed entry');
    });

    await step('remove a next action asks for confirmation', async () => {
      await page.getByRole('button', { name: 'Set next action' }).click();
      await dialog().getByRole('combobox', { name: 'Type' }).click();
      await page.getByRole('option', { name: 'Follow up', exact: true }).click();
      await dialog().getByLabel('Due date').fill('2027-02-01');
      await dialog().getByRole('button', { name: 'Save' }).click();
      await dialog().waitFor({ state: 'detached' });
      await page.waitForTimeout(800);
      await page.getByRole('button', { name: 'Remove', exact: true }).click();
      await dialog().getByRole('button', { name: 'Cancel' }).click();
      await dialog().waitFor({ state: 'detached' });
      assert((await rest(`/next_actions?opportunity_id=eq.${oppId}`)).length === 1, 'removed without confirming');
      await page.getByRole('button', { name: 'Remove', exact: true }).click();
      await dialog().getByRole('button', { name: 'Remove' }).click();
      await dialog().waitFor({ state: 'detached' });
      await page.waitForTimeout(1000);
      assert((await rest(`/next_actions?opportunity_id=eq.${oppId}`)).length === 0, 'not removed');
      assert((await timeline()).some((t) => t.entry_type === 'next_action_removed'), 'no removed entry');
    });

    // ---- notes
    await step('add, edit and delete a note', async () => {
      await open();
      await page.getByLabel('New note').fill('First thoughts on the scope');
      await page.getByRole('button', { name: 'Add note' }).click();
      await page.locator('li', { hasText: 'First thoughts on the scope' }).waitFor();
      let notes = await rest(`/notes?opportunity_id=eq.${oppId}`);
      assert(notes.length === 1 && notes[0].author_id === 1, 'note not stored: ' + JSON.stringify(notes.map((n) => ({ a: n.author_id, t: n.text }))));
      await page.getByRole('button', { name: 'Edit note' }).click();
      await page.getByLabel('Note text').fill('Revised thoughts on the scope');
      await page.getByRole('button', { name: 'Save' }).click();
      await page.locator('li p', { hasText: 'Revised thoughts on the scope' }).waitFor();
      notes = await rest(`/notes?opportunity_id=eq.${oppId}`);
      assert(notes[0].text === 'Revised thoughts on the scope', 'edit not stored');
      await page.getByRole('button', { name: 'Delete note' }).click();
      await dialog().getByRole('button', { name: 'Delete' }).click();
      await dialog().waitFor({ state: 'detached' });
      await page.waitForTimeout(1000);
      assert((await rest(`/notes?opportunity_id=eq.${oppId}`)).length === 0, 'note not deleted');
      assert((await rest(`/timeline_entries?opportunity_id=eq.${oppId}&entry_type=eq.note`)).length === 0, 'timeline entry of the note remains');
    });

    await step('empty note is rejected', async () => {
      await page.getByRole('button', { name: 'Add note' }).click();
      await page.getByRole('alert').filter({ hasText: 'required' }).waitFor();
    });

    await step('another user cannot edit or delete the note', async () => {
      await page.getByLabel('New note').fill('Sophie wrote this');
      await page.getByRole('button', { name: 'Add note' }).click();
      await page.locator('li', { hasText: 'Sophie wrote this' }).waitFor();
      await page.locator('[aria-labelledby=user-switcher-label]').click();
      await page.getByRole('option', { name: 'Daan Jansen' }).click();
      await page.waitForTimeout(2400);
      await page.reload({ waitUntil: 'networkidle' });
      await page.locator('li', { hasText: 'Sophie wrote this' }).waitFor();
      assert((await page.getByRole('button', { name: 'Edit note' }).count()) === 0, 'edit offered to a non-author');
      await page.locator('[aria-labelledby=user-switcher-label]').click();
      await page.getByRole('option', { name: 'Sophie de Vries' }).click();
      await page.waitForTimeout(2400);
    });

    // ---- contacts
    await step('link a contact, change its role, unlink with confirmation', async () => {
      await open();
      await page.getByRole('button', { name: 'Link contact' }).click();
      await dialog().getByRole('combobox', { name: 'Contact' }).click();
      await page.getByRole('option', { name: 'Zed Alpha', exact: true }).click();
      await dialog().getByRole('combobox', { name: 'Role' }).click();
      await page.getByRole('option', { name: 'Champion', exact: true }).click();
      await dialog().getByRole('button', { name: 'Link contact' }).click();
      await dialog().waitFor({ state: 'detached' });
      await page.getByRole('cell', { name: 'Zed Alpha', exact: true }).waitFor();
      let links = await rest(`/opportunity_contacts?opportunity_id=eq.${oppId}`);
      assert(links.length === 1 && links[0].role === 'champion', 'link not stored');
      await page.getByRole('combobox', { name: 'Role of Zed Alpha' }).click();
      await page.getByRole('option', { name: 'Decision maker', exact: true }).click();
      links = await until(() => rest(`/opportunity_contacts?opportunity_id=eq.${oppId}`), (l) => l[0] && l[0].role === 'decision_maker', 'role not changed');
      await page.getByRole('button', { name: 'Unlink Zed Alpha' }).click();
      await dialog().getByRole('button', { name: 'Cancel' }).click();
      await dialog().waitFor({ state: 'detached' });
      assert((await rest(`/opportunity_contacts?opportunity_id=eq.${oppId}`)).length === 1, 'unlinked without confirming');
      await page.getByRole('button', { name: 'Unlink Zed Alpha' }).click();
      await dialog().getByRole('button', { name: 'Unlink', exact: true }).click();
      await dialog().waitFor({ state: 'detached' });
      await until(() => rest(`/opportunity_contacts?opportunity_id=eq.${oppId}`), (l) => l.length === 0, 'not unlinked');
    });

    await step('the link dialog only offers contacts of this company that are not linked yet', async () => {
      await page.getByRole('button', { name: 'Link contact' }).click();
      await dialog().getByRole('combobox', { name: 'Contact' }).click();
      await page.getByRole('option').first().waitFor();
      const names = await page.getByRole('option').allInnerTexts();
      assert(names.sort().join('|') === 'Zed Alpha|Zed Beta', 'unexpected contact options: ' + names.join(','));
      await page.keyboard.press('Escape');
      await dialog().getByRole('button', { name: 'Cancel' }).click();
    });

    await page.screenshot({ path: 'screenshots/opp-edit-final.png', fullPage: true });
    results.push(['INFO', 'page errors: ' + JSON.stringify(errors)]);
  } catch (e) {
    results.push(['FAIL', 'setup or crash :: ' + String(e.message).slice(0, 300)]);
  } finally {
    await browser.close();
    // ---- cleanup of the scratch records
    try {
      if (oppId) {
        await rest(`/timeline_entries?opportunity_id=eq.${oppId}`, 'DELETE');
        await rest(`/notes?opportunity_id=eq.${oppId}`, 'DELETE');
        await rest(`/next_actions?opportunity_id=eq.${oppId}`, 'DELETE');
        await rest(`/opportunity_contacts?opportunity_id=eq.${oppId}`, 'DELETE');
        await rest(`/opportunity_propositions?opportunity_id=eq.${oppId}`, 'DELETE');
        await rest(`/opportunities?id=eq.${oppId}`, 'DELETE');
      }
      if (companyId) {
        await rest(`/timeline_entries?company_id=eq.${companyId}`, 'DELETE');
        for (const id of contactIds) {
          await rest(`/timeline_entries?contact_id=eq.${id}`, 'DELETE');
          await rest(`/contacts?id=eq.${id}`, 'DELETE');
        }
        await rest(`/companies?id=eq.${companyId}`, 'DELETE');
      }
      const left = await rest('/companies?name=eq.ZZ%20Test%20Co&select=id');
      results.push(['INFO', 'cleanup done, scratch companies left: ' + left.length]);
    } catch (e) {
      results.push(['FAIL', 'cleanup :: ' + String(e.message).slice(0, 300)]);
    }
    for (const [status, line] of results) console.log(status.padEnd(5), line);
    console.log(`\n${results.filter((r) => r[0] === 'PASS').length} passed, ${results.filter((r) => r[0] === 'FAIL').length} failed`);
  }
})();

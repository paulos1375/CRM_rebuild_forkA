// End-to-end test of the free text limit (spec/04, Validation): a note, the note of a next
// action, a closing note and an outcome note are at most 5,000 characters. A longer text is
// refused with a message, never cut off, in the app and in the database.
//
// It needs the dev server running (npm run dev) and the Supabase variables in .env.local.
// Every record it creates is named "ZZ" and removed at the end.
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-text-limits.js
const { chromium, webkit } = require('playwright');
const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL + '/rest/v1';
const KEY = process.env.SUPABASE_SECRET_KEY;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };

async function rest(path, method = 'GET', body) {
  const res = await fetch(URL_ + path, { method, headers: { ...H, Prefer: 'return=representation' }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}
// A write the database should refuse: returns the error code, or 'accepted'.
async function attempt(path, method, body) {
  const res = await fetch(URL_ + path, { method, headers: { ...H, Prefer: 'return=representation' }, body: JSON.stringify(body) });
  if (res.ok) return 'accepted';
  return (await res.json()).code;
}

const results = [];
let livePage = null;
let failures = 0;
let currentStep = '';
async function step(name, fn) {
  currentStep = name;
  try { await fn(); results.push(['PASS', name]); }
  catch (e) {
    results.push(['FAIL', name + ' :: ' + String(e.message).split('\n').slice(0, 3).join(' | ').slice(0, 400)]);
    failures += 1;
    try { await livePage.screenshot({ path: `screenshots/e2e-text-fail-${failures}.png`, fullPage: true }); } catch {}
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }
const long = (n) => 'a'.repeat(n);

(async () => {
  const browser = await engine.launch({ headless: true });
  let companyId, oppId;
  try {
    const [company] = await rest('/companies', 'POST', { name: 'ZZ Limits Co', owner_id: 1 });
    companyId = company.id;
    const [opp] = await rest('/opportunities', 'POST', { name: 'ZZ Limits Opp', company_id: companyId, owner_id: 1 });
    oppId = opp.id;
    await rest('/next_actions', 'POST', { opportunity_id: oppId, type: 'follow_up', due_date: '2027-01-15' });

    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    livePage = page;
    const errors = [];
    page.on('pageerror', (e) => errors.push(`[during "${currentStep}"] ` + String(e).slice(0, 160)));
    if (process.env.DEBUG_CONSOLE) page.on('requestfailed', (r) => console.log('REQFAILED', currentStep.slice(0, 40), r.method(), r.url().slice(0, 90), r.failure() && r.failure().errorText));
    if (process.env.DEBUG_CONSOLE) page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log('CONSOLE', m.type(), m.text().slice(0, 200)); });
    const notes = async () => rest(`/notes?opportunity_id=eq.${oppId}&select=text`);
    await page.goto(`${BASE}/opportunities/${oppId}`, { waitUntil: 'networkidle' });

    await step('a note of 5,001 characters is refused with a message, and nothing is stored', async () => {
      await page.getByLabel('New note').fill(long(5001));
      await page.getByRole('button', { name: 'Add note' }).click();
      await page.getByRole('alert').filter({ hasText: '5,000 characters or fewer' }).waitFor();
      assert((await notes()).length === 0, 'a note was stored');
    });

    await step('a note of exactly 5,000 characters is stored whole, not cut off', async () => {
      await page.getByLabel('New note').fill(long(5000));
      await page.getByRole('button', { name: 'Add note' }).click();
      let stored = [];
      for (let i = 0; i < 40 && stored.length === 0; i++) { stored = await notes(); if (!stored.length) await page.waitForTimeout(150); }
      assert(stored.length === 1 && stored[0].text.length === 5000, `stored ${stored.map((n) => n.text.length)}`);
      // Let the page finish its refresh before the next step reloads it, or the reload cancels the request in flight.
      await page.getByRole('listitem').filter({ hasText: 'aaaa' }).first().waitFor();
      await page.waitForLoadState('networkidle');
    });

    await step('editing a note to over 5,000 characters is refused and the note keeps its text', async () => {
      await page.reload({ waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Edit note' }).first().click();
      const box = page.getByRole('textbox').filter({ hasText: 'aaaa' }).first();
      await box.fill(long(5001));
      await page.getByRole('button', { name: 'Save' }).first().click();
      await page.getByRole('alert').filter({ hasText: '5,000 characters or fewer' }).waitFor();
      const stored = await notes();
      assert(stored[0].text.length === 5000, 'the note changed: ' + stored[0].text.length);
    });

    await step('an outcome note over 5,000 characters is refused, with its own message', async () => {
      await page.reload({ waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Complete', exact: true }).click();
      await page.getByRole('dialog').getByLabel('Outcome note (optional)').fill(long(5001));
      // A long unbroken text must not widen the dialog and push its buttons out of the window.
      const submit = page.getByRole('dialog').getByRole('button', { name: 'Complete next action' });
      await submit.waitFor();
      const dialogBox = await page.getByRole('dialog').boundingBox();
      const buttonBox = await submit.boundingBox();
      const box = await page.getByRole('dialog').getByLabel('Outcome note (optional)').boundingBox();
      assert(dialogBox.width <= 1440, 'the dialog is wider than the window: ' + dialogBox.width);
      assert(box.x + box.width <= dialogBox.x + dialogBox.width + 1, 'the text box sticks out of the dialog');
      assert(buttonBox.x >= 0 && buttonBox.x + buttonBox.width <= 1440 && buttonBox.y + buttonBox.height <= 1000, 'the button is outside the window');
      await submit.click();
      await page.getByRole('dialog').getByRole('alert').filter({ hasText: '5,000 characters or fewer' }).waitFor();
      assert((await rest(`/next_actions?opportunity_id=eq.${oppId}`)).length === 1, 'the next action was completed anyway');
    });

    await step('an outcome note of exactly 5,000 characters completes the action', async () => {
      await page.getByRole('dialog').getByLabel('Outcome note (optional)').fill(long(5000));
      await page.getByRole('dialog').getByRole('button', { name: 'Complete next action' }).click();
      await page.getByRole('dialog').waitFor({ state: 'detached' });
      let left = 1;
      for (let i = 0; i < 40 && left !== 0; i++) { left = (await rest(`/next_actions?opportunity_id=eq.${oppId}`)).length; if (left) await page.waitForTimeout(150); }
      assert(left === 0, 'the action is still there');
      const entry = (await rest(`/timeline_entries?opportunity_id=eq.${oppId}&entry_type=eq.next_action_completed&select=detail`))[0];
      assert(entry && entry.detail.length > 5000 && entry.detail.length < 5200, 'entry length ' + (entry && entry.detail.length));
      await page.waitForLoadState('networkidle');
    });

    await step('the database refuses a note over 5,000 characters', async () => {
      assert((await attempt('/notes', 'POST', { opportunity_id: oppId, text: long(5001), author_id: 1 })) === '23514', 'a long note was accepted');
      assert((await attempt('/notes', 'POST', { opportunity_id: oppId, text: long(5000), author_id: 1 })) === 'accepted', 'a note of 5,000 was refused');
    });

    await step('the database refuses a closing note and a next action note over 5,000 characters', async () => {
      assert((await attempt(`/opportunities?id=eq.${oppId}`, 'PATCH', { closing_note: long(5001) })) === '23514', 'a long closing note was accepted');
      assert((await attempt(`/opportunities?id=eq.${oppId}`, 'PATCH', { closing_note: long(5000) })) === 'accepted', 'a closing note of 5,000 was refused');
      assert((await attempt('/next_actions', 'POST', { opportunity_id: oppId, type: 'other', due_date: '2027-02-01', note: long(5001) })) === '23514', 'a long next action note was accepted');
    });

    await step('the database refuses a timeline detail over 11,000 characters, and counts characters not bytes', async () => {
      assert((await attempt('/timeline_entries', 'POST', { opportunity_id: oppId, entry_type: 'created', detail: long(11001) })) === '23514', 'a long detail was accepted');
      assert((await attempt('/timeline_entries', 'POST', { opportunity_id: oppId, entry_type: 'created', detail: '😀'.repeat(11000) })) === 'accepted', 'emoji were counted as more than one character');
    });

    await step('no page errors', async () => { assert(errors.length === 0, errors.join(' | ')); });
  } catch (e) {
    results.push(['FAIL', 'setup :: ' + e.message]);
    failures += 1;
  } finally {
    try {
      if (oppId) {
        await rest(`/timeline_entries?opportunity_id=eq.${oppId}`, 'DELETE');
        await rest(`/notes?opportunity_id=eq.${oppId}`, 'DELETE');
        await rest(`/next_actions?opportunity_id=eq.${oppId}`, 'DELETE');
        await rest(`/opportunities?id=eq.${oppId}`, 'DELETE');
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

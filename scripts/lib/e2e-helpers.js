// What every browser test (scripts/e2e-*.js) shares: the browser engine, the app address,
// access to the database for scratch records, recording of checks, and running the test.
const { chromium, webkit } = require('playwright');

// BROWSER=webkit runs a test in Safari's engine.
const engine = process.env.BROWSER === 'webkit' ? webkit : chromium;
const BASE = process.env.BASE_URL || 'http://localhost:3000';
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

// Deletes the processes and the project of an opportunity, with their tasks and timeline entries. A
// win starts a process and creates a project, so a scratch opportunity that was won has to be cleaned
// up with this before it is deleted.
async function deleteProcessesOf(opportunityId) {
  const processes = await rest(`/processes?opportunity_id=eq.${opportunityId}&select=id`);
  await rest(`/timeline_entries?opportunity_id=eq.${opportunityId}&process_id=not.is.null`, 'DELETE');
  for (const p of processes) await rest(`/process_tasks?process_id=eq.${p.id}`, 'DELETE');
  await rest(`/processes?opportunity_id=eq.${opportunityId}`, 'DELETE');
  await deleteProjects(`opportunity_id=eq.${opportunityId}`);
}

// Deletes the projects that match a filter, with their timeline entries.
async function deleteProjects(filter) {
  const projects = await rest(`/projects?${filter}&select=id`);
  for (const p of projects) await rest(`/timeline_entries?project_id=eq.${p.id}`, 'DELETE');
  if (projects.length) await rest(`/projects?${filter}`, 'DELETE');
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

// Collects the outcome of each check. A failed step saves a screenshot of the watched page
// as screenshots/<shotName>-fail-<n>.png and the test goes on with the next step.
function createReport(shotName) {
  const results = [];
  let page = null;
  let current = '';
  const count = (status) => results.filter(([s]) => s === status).length;
  const fail = (name, message) => results.push(['FAIL', `${name} :: ${String(message).split('\n').slice(0, 3).join(' | ').slice(0, 400)}`]);

  return {
    fail,
    watch(p) { page = p; },
    current: () => current,
    info(line) { results.push(['INFO', line]); },
    skip(name) { results.push(['SKIP', name]); },
    async step(name, fn) {
      current = name;
      try {
        await fn();
        results.push(['PASS', name]);
      } catch (e) {
        fail(name, e.message);
        try { await page.screenshot({ path: `screenshots/${shotName}-fail-${count('FAIL')}.png`, fullPage: true }); } catch {}
      }
    },
    // Prints every outcome and ends the process, with exit code 1 when anything failed.
    finish() {
      for (const [status, line] of results) console.log(status.padEnd(5), line);
      const skipped = count('SKIP') ? `, ${count('SKIP')} skipped` : '';
      console.log(`\n${count('PASS')} passed, ${count('FAIL')} failed${skipped}`);
      process.exit(count('FAIL') ? 1 : 0);
    },
  };
}

// Starts a test. Anything it does not catch itself is printed and fails the run.
function run(test) {
  test().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

/**
 * page.goto that survives the page still moving on by itself after a completion (the process page replaces its
 * own address once a task is done, which in Safari's engine can overlap with the next goto).
 */
async function gotoSettled(page, url) {
  try {
    await page.goto(url, { waitUntil: 'networkidle' });
  } catch (e) {
    if (!/interrupted by another navigation/.test(String(e))) throw e;
    await page.waitForLoadState('networkidle');
    if (page.url() !== url) await page.goto(url, { waitUntil: 'networkidle' });
  }
}

// A scratch opportunity in Negotiation with a proposition, so it can be won. Returns its id.
async function createScratchOpportunity(companyId, name) {
  const [prop] = await rest('/propositions?select=id&active=eq.true&limit=1');
  const [o] = await rest('/opportunities', 'POST', {
    name, company_id: companyId, owner_id: 2, stage: 'negotiation', deal_value: 10000, win_percentage: 60,
    expected_close_date: '2027-06-01', project_start_date: '2027-07-01', project_end_date: '2027-12-01',
  });
  await rest('/opportunity_propositions', 'POST', { opportunity_id: o.id, proposition_id: prop.id });
  return o.id;
}

// Deletes a scratch opportunity with everything that hangs on it (a win starts a process and a project).
async function deleteScratchOpportunity(id) {
  await deleteProcessesOf(id);
  await rest(`/timeline_entries?opportunity_id=eq.${id}`, 'DELETE');
  await rest(`/opportunity_propositions?opportunity_id=eq.${id}`, 'DELETE');
  await rest(`/opportunities?id=eq.${id}`, 'DELETE');
}

// Deletes a scratch company, and returns how many companies with its name are left (0 when the cleanup worked).
async function deleteScratchCompany(companyId, name) {
  await rest(`/timeline_entries?company_id=eq.${companyId}`, 'DELETE');
  await rest(`/companies?id=eq.${companyId}`, 'DELETE');
  return (await rest(`/companies?name=eq.${encodeURIComponent(name)}&select=id`)).length;
}

// Moves an opportunity to another stage through the screen, like a user: the stage menu, the closing details
// for Won and Lost, and the confirmation when leaving Won with a running project start (spec/11 rule 5).
async function moveStage(page, id, label) {
  const dialog = () => page.getByRole('dialog');
  const stageOf = async () => (await rest(`/opportunities?id=eq.${id}&select=stage`))[0].stage;
  const leaving = (await rest(`/processes?opportunity_id=eq.${id}&type=eq.project_start&status=eq.running&select=id`)).length > 0 && label !== 'Won';
  await page.goto(`${BASE}/opportunities/${id}`, { waitUntil: 'networkidle' });
  await page.getByRole('combobox', { name: 'Stage' }).click();
  await page.getByRole('option', { name: label, exact: true }).click();
  if (label === 'Won' || label === 'Lost') {
    await dialog().waitFor();
    await dialog().getByRole('combobox', { name: 'Closing reason' }).click();
    await page.getByRole('option', { name: 'Other', exact: true }).click();
    await dialog().getByLabel('Closing note').fill('ZZ test');
    await dialog().getByRole('button', { name: `Move to ${label}` }).click();
    if (!leaving) await dialog().waitFor({ state: 'detached' });
  }
  if (leaving) await dialog().getByRole('button', { name: 'Move', exact: true }).click();
  const want = label.toLowerCase();
  for (let i = 0; i < 60 && (await stageOf()) !== want; i++) await page.waitForTimeout(150);
  assert((await stageOf()) === want, `stage did not become ${want}`);
}

module.exports = { engine, BASE, URL_, H, rest, deleteProcessesOf, deleteProjects, createScratchOpportunity, deleteScratchOpportunity, deleteScratchCompany, moveStage, assert, createReport, run, gotoSettled };

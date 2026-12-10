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

module.exports = { engine, BASE, URL_, H, rest, deleteProcessesOf, deleteProjects, assert, createReport, run, gotoSettled };

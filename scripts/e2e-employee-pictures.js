// End-to-end test of employee pictures and the team of a project (spec/14): upload, replace and remove a picture,
// refused files, the initials circle, the picture served by the app and nowhere else, the team strip on the
// project page and in the Projects list (each employee once, in role need order, "+N" above 8), and a picture
// that cannot be loaded falling back to the initials.
//
// It needs the dev server running, the Supabase variables in .env.local and the employee_pictures migration applied.
// It creates its own scratch employees and projects (ZZ) and removes them, and their picture files, at the end.
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-employee-pictures.js
//
// BROWSER=webkit runs it in Safari's engine, BASE_URL points it at another dev server.
const zlib = require('zlib');
const { engine, BASE, URL_, H, rest, deleteProjects, assert, createReport, run } = require('./lib/e2e-helpers');

const report = createReport('e2e-employee-pictures');
const { step } = report;

// A solid PNG of the given size, made here so the test needs no picture files and no libraries.
function png(width, height, [r, g, b]) {
  const crc = (buf) => {
    const c = Buffer.alloc(4);
    c.writeUInt32BE(zlib.crc32(buf) >>> 0);
    return c;
  };
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    return Buffer.concat([length, body, crc(body)]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.alloc(width * 3 + 1);
  for (let x = 0; x < width; x++) row.set([r, g, b], 1 + x * 3);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// The size of a lossy WebP, read from its header.
function webpSize(bytes) {
  assert(bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP', 'not a WebP');
  assert(bytes.subarray(12, 16).toString() === 'VP8 ', 'not a lossy WebP');
  return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
}

const storageHeaders = { apikey: H.apikey, Authorization: H.Authorization };
const storageStatus = async (key) => (await fetch(`${URL_.replace('/rest/v1', '')}/storage/v1/object/employee-pictures/${key}`, { headers: storageHeaders })).status;

run(async () => {
  const employeeIds = [];
  const projectIds = [];
  const browser = await engine.launch({ headless: true });
  try {
    const mk = async (name) => {
      const [e] = await rest('/employees', 'POST', { name });
      employeeIds.push(e.id);
      return e;
    };
    const paul = await mk('ZZ Paul Pictures');
    const frank = await mk('ZZ Frank Pictures');
    const keyOf = async (id) => (await rest(`/employees?id=eq.${id}&select=picture_key`))[0].picture_key;
    const newProject = async (name) => {
      const [p] = await rest('/projects', 'POST', { name, kind: 'internal', lead_id: 1, start_date: '2027-03-01', end_date: '2027-06-30' });
      projectIds.push(p.id);
      return p;
    };
    const staff = (project, employeeId) => rest('/role_needs', 'POST', { project_id: project.id, fte: 0.2, employee_id: employeeId });

    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    report.watch(page);
    const errors = [];
    page.on('pageerror', (e) => {
      if (String(e.stack || '').includes('flushComponentPerformance')) return;
      if (/Load failed|__nextjs_original-stack-frames/.test(String(e))) return;
      errors.push(String(e).slice(0, 160));
    });
    const until = async (read, ok, msg) => {
      for (let i = 0; i < 60; i++) { const v = await read(); if (ok(v)) return v; await page.waitForTimeout(150); }
      throw new Error(msg);
    };
    const open = (id) => page.goto(`${BASE}/employees/${id}`, { waitUntil: 'networkidle' });
    const upload = async (file) => {
      await page.locator('input[type=file]').setInputFiles(file);
    };
    const photo = (name = 'photo.png', color = [200, 60, 60], size = [300, 150]) => ({ name, mimeType: 'image/png', buffer: png(size[0], size[1], color) });

    await step('an employee without a picture shows the initials circle and the upload button', async () => {
      await open(paul.id);
      await page.getByRole('img', { name: 'ZZ Paul Pictures' }).getByText('ZP').waitFor();
      await page.getByRole('button', { name: 'Upload picture' }).waitFor();
      assert((await page.getByRole('button', { name: 'Remove picture' }).count()) === 0, 'Remove is offered without a picture');
      const res = await fetch(`${BASE}/employees/${paul.id}/picture`);
      assert(res.status === 404, `the picture route should be 404, got ${res.status}`);
    });

    let firstKey;
    await step('uploading a picture saves a square WebP of the middle and shows it', async () => {
      await upload(photo());
      firstKey = await until(() => keyOf(paul.id), (k) => k !== null, 'no picture key was stored');
      assert(new RegExp(`^${paul.id}/[0-9a-f-]+\\.webp$`).test(firstKey), `odd key ${firstKey}`);
      await page.getByRole('button', { name: 'Replace picture' }).waitFor();
      await page.getByRole('button', { name: 'Remove picture' }).waitFor();
      const img = page.getByRole('img', { name: 'ZZ Paul Pictures' }).locator('img');
      await img.waitFor();
      const res = await fetch(`${BASE}/employees/${paul.id}/picture?v=${encodeURIComponent(firstKey)}`);
      assert(res.status === 200 && res.headers.get('content-type') === 'image/webp', 'the picture is not served as WebP');
      assert(/private/.test(res.headers.get('cache-control') || ''), 'the picture may be cached by a shared cache');
      const size = webpSize(Buffer.from(await res.arrayBuffer()));
      assert(size.width === 320 && size.height === 320, `expected 320 x 320, got ${size.width} x ${size.height}`);
      assert((await storageStatus(firstKey)) === 200, 'the file is not in the bucket');
    });

    await step('the bucket is private: the file cannot be fetched without the key of the server', async () => {
      const url = `${URL_.replace('/rest/v1', '')}/storage/v1/object/public/employee-pictures/${firstKey}`;
      assert((await fetch(url)).status >= 400, 'the picture is public');
      const anonymous = await fetch(`${URL_.replace('/rest/v1', '')}/storage/v1/object/employee-pictures/${firstKey}`);
      assert(anonymous.status >= 400, 'the picture can be read without a key');
    });

    await step('a file that is not a picture, an SVG and a file over 2 MB are refused and change nothing', async () => {
      await upload({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('this is plain text, not a picture') });
      await page.getByRole('alert').getByText(/JPEG, PNG or WebP/).waitFor();
      await upload({ name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>') });
      await page.getByRole('alert').getByText(/JPEG, PNG or WebP/).waitFor();
      await upload({ name: 'big.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(2 * 1024 * 1024)]) });
      await page.getByRole('alert').getByText(/larger than 2 MB/).waitFor();
      assert((await keyOf(paul.id)) === firstKey, 'a refused file changed the picture');
    });

    await step('a file that only starts like a picture is refused', async () => {
      await upload({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('garbage that is not a png')]) });
      await page.getByRole('alert').getByText(/JPEG, PNG or WebP/).waitFor();
      assert((await keyOf(paul.id)) === firstKey, 'a broken file changed the picture');
    });

    await step('replacing the picture gives a new address and deletes the old file', async () => {
      await upload(photo('second.png', [60, 60, 200], [120, 200]));
      const second = await until(() => keyOf(paul.id), (k) => k !== firstKey, 'the picture was not replaced');
      assert((await storageStatus(second)) === 200, 'the new file is missing');
      assert((await storageStatus(firstKey)) >= 400, 'the old file is still in the bucket');
      // The page shows the new picture once it has refreshed.
      const src = () => page.getByRole('img', { name: 'ZZ Paul Pictures' }).locator('img').getAttribute('src').catch(() => null);
      await until(src, (v) => v !== null && new URL(v, BASE).search.includes(encodeURIComponent(second)), 'the page still points at the old picture');
    });

    await step('removing the picture deletes the file and brings back the initials', async () => {
      const key = await keyOf(paul.id);
      await page.getByRole('button', { name: 'Remove picture' }).click();
      await until(() => keyOf(paul.id), (k) => k === null, 'the picture was not removed');
      assert((await storageStatus(key)) >= 400, 'the file is still in the bucket');
      await page.getByRole('img', { name: 'ZZ Paul Pictures' }).getByText('ZP').waitFor();
      await page.getByRole('button', { name: 'Upload picture' }).waitFor();
    });

    await step('the team of a project shows each employee once, in role order, with their pictures', async () => {
      await open(paul.id);
      await upload(photo('paul.png', [200, 60, 60]));
      await until(() => keyOf(paul.id), (k) => k !== null, 'no picture for the first employee');
      await open(frank.id);
      await upload(photo('frank.png', [60, 160, 60], [200, 200]));
      await until(() => keyOf(frank.id), (k) => k !== null, 'no picture for the second employee');
      const project = await newProject('ZZ Pictures Team');
      await staff(project, frank.id);
      await staff(project, paul.id);
      await staff(project, frank.id); // a second role of the same person
      await rest('/role_needs', 'POST', { project_id: project.id, fte: 0.2 }); // a role without an employee
      await page.goto(`${BASE}/projects/${project.id}`, { waitUntil: 'networkidle' });
      const team = page.getByRole('list', { name: 'Team' });
      await team.waitFor();
      const names = await team.getByRole('link').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
      assert(JSON.stringify(names) === JSON.stringify(['ZZ Frank Pictures', 'ZZ Paul Pictures']), `team was ${JSON.stringify(names)}`);
      assert((await team.locator('img').count()) === 2, 'the team should show two pictures');
      assert(/^\/employees\/\d+\/picture\?v=/.test((await team.locator('img').first().getAttribute('src')) ?? ''), 'the picture does not come from the app');
      await team.getByRole('link', { name: 'ZZ Paul Pictures' }).hover();
      await team.getByText('ZZ Paul Pictures', { exact: true }).waitFor();
    });

    await step('the picked employee on a role line has a thumbnail, and the strip opens the employee', async () => {
      const [project] = await rest('/projects?name=eq.ZZ%20Pictures%20Team&select=id');
      await page.goto(`${BASE}/projects/${project.id}`, { waitUntil: 'networkidle' });
      const lines = page.getByTestId('role-need');
      assert((await lines.first().locator('img').count()) === 1, 'the role line has no thumbnail');
      await page.getByRole('list', { name: 'Team' }).getByRole('link', { name: 'ZZ Frank Pictures' }).click();
      await page.waitForURL(new RegExp(`/employees/${frank.id}$`));
    });

    await step('the Projects list shows the team strip in the Staffing column', async () => {
      await page.goto(`${BASE}/projects`, { waitUntil: 'networkidle' });
      const row = page.getByRole('row', { name: /ZZ Pictures Team/ });
      await row.getByRole('list', { name: 'Team' }).waitFor();
      assert((await row.getByRole('list', { name: 'Team' }).getByRole('link').count()) === 2, 'the row should show two people');
    });

    await step('a project with nobody picked shows no strip', async () => {
      const empty = await newProject('ZZ Pictures Empty');
      await rest('/role_needs', 'POST', { project_id: empty.id, fte: 0.2 });
      await page.goto(`${BASE}/projects/${empty.id}`, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'ZZ Pictures Empty' }).waitFor();
      assert((await page.getByRole('list', { name: 'Team' }).count()) === 0, 'a strip is shown for nobody');
    });

    await step('more than 8 people end in a "+N" circle', async () => {
      const big = await newProject('ZZ Pictures Big');
      for (let i = 1; i <= 10; i++) {
        const e = await mk(`ZZ Crowd ${String(i).padStart(2, '0')}`);
        await staff(big, e.id);
      }
      await page.goto(`${BASE}/projects/${big.id}`, { waitUntil: 'networkidle' });
      const team = page.getByRole('list', { name: 'Team' });
      await team.waitFor();
      assert((await team.getByRole('link', { name: /^ZZ Crowd/ }).count()) === 8, 'the strip should show 8 people');
      await team.getByLabel('2 more').waitFor();
    });

    await step('a picture that cannot be loaded falls back to the initials', async () => {
      const broken = await mk('ZZ Broken Pictures');
      await rest(`/employees?id=eq.${broken.id}`, 'PATCH', { picture_key: `${broken.id}/missing.webp` });
      await open(broken.id);
      await page.getByRole('img', { name: 'ZZ Broken Pictures' }).getByText('ZP').waitFor();
    });

    await step('the Employees list shows a thumbnail or the initials before every name', async () => {
      await page.goto(`${BASE}/employees`, { waitUntil: 'networkidle' });
      const row = page.getByRole('row', { name: /ZZ Frank Pictures/ });
      assert((await row.locator('img').count()) === 1, 'Frank should have a picture in the list');
      const none = page.getByRole('row', { name: /ZZ Crowd 01/ });
      await none.getByText('Z0', { exact: true }).waitFor();
    });

    await step('the picture route refuses ids that are not ids', async () => {
      for (const bad of ['abc', '0', '-1', '1.5']) {
        const res = await fetch(`${BASE}/employees/${bad}/picture`);
        assert(res.status === 404, `${bad} gave ${res.status}`);
      }
    });

    await step('no page errors', async () => {
      assert(errors.length === 0, errors.join(' | '));
    });
  } catch (e) {
    report.fail('setup or crash', e.message);
  } finally {
    await browser.close();
    try {
      for (const id of projectIds) {
        await rest(`/timeline_entries?project_id=eq.${id}`, 'DELETE');
        await rest(`/role_needs?project_id=eq.${id}`, 'DELETE');
      }
      await deleteProjects(`name=like.ZZ%20Pictures*`);
      for (const id of employeeIds) {
        const [{ picture_key: key } = {}] = await rest(`/employees?id=eq.${id}&select=picture_key`);
        if (key) await fetch(`${URL_.replace('/rest/v1', '')}/storage/v1/object/employee-pictures/${key}`, { method: 'DELETE', headers: storageHeaders });
        await rest(`/employee_levels?employee_id=eq.${id}`, 'DELETE');
        await rest(`/employees?id=eq.${id}`, 'DELETE');
      }
      const left = (await rest('/employees?name=like.ZZ*&select=id')).length;
      report.info('cleanup done, scratch employees left: ' + left);
    } catch (e) {
      report.fail('cleanup', e.message);
    }
    report.finish();
  }
});

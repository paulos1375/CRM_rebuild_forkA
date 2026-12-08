// End-to-end test of the hardening from the security audit: the security headers on pages and
// on the logo route, the flags on the "acting as" cookie, and that a page script cannot read it.
//
// It needs the dev server running (npm run dev) and the Supabase variables in .env.local. It
// writes nothing: switching the user only sets a cookie in the test browser.
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-security.js
const { engine, BASE, assert, createReport, run } = require('./lib/e2e-helpers');

const report = createReport('e2e-security');
const { step } = report;

run(async () => {
  const browser = await engine.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    report.watch(page);

    await step('pages carry the security headers', async () => {
      for (const path of ['/companies', '/opportunities', '/settings', '/logo/not_a_domain?size=48', '/does-not-exist']) {
        const r = await fetch(BASE + path);
        const h = (k) => r.headers.get(k) || '';
        assert(h('x-frame-options') === 'DENY', `${path}: x-frame-options is "${h('x-frame-options')}"`);
        assert(h('content-security-policy').includes("frame-ancestors 'none'"), `${path}: no frame-ancestors`);
        assert(h('x-content-type-options').split(',')[0].trim() === 'nosniff', `${path}: no nosniff`);
        assert(h('referrer-policy') === 'strict-origin-when-cross-origin', `${path}: referrer-policy is "${h('referrer-policy')}"`);
        assert(h('permissions-policy').includes('camera=()'), `${path}: no permissions-policy`);
      }
    });

    await step('the app still works with the headers on', async () => {
      await page.goto(BASE + '/companies', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'Companies' }).waitFor();
    });

    await step('the acting-as cookie is HttpOnly, Lax, and a script on the page cannot read it', async () => {
      await page.locator('[aria-labelledby=user-switcher-label]').click();
      const options = page.getByRole('option');
      const names = await options.allTextContents();
      assert(names.length >= 2, 'fewer than two users');
      await options.nth(1).click();
      await page.waitForFunction(() => true);
      let cookie;
      for (let i = 0; i < 40 && !cookie; i++) {
        cookie = (await context.cookies()).find((c) => c.name === 'crm_user_id');
        if (!cookie) await page.waitForTimeout(150);
      }
      assert(cookie, 'the cookie was not set');
      assert(cookie.httpOnly === true, 'the cookie is readable by scripts');
      assert(cookie.sameSite === 'Lax', 'sameSite is ' + cookie.sameSite);
      // Secure is set in production builds. It is only asserted on https, because local servers run on http.
      if (BASE.startsWith('https:')) assert(cookie.secure === true, 'the cookie is not Secure on https');
      const visible = await page.evaluate(() => document.cookie);
      assert(!visible.includes('crm_user_id'), 'document.cookie shows the cookie: ' + visible);
    });

    await step('the page still shows the chosen user after the cookie became HttpOnly', async () => {
      await page.reload({ waitUntil: 'networkidle' });
      const shown = await page.locator('[aria-labelledby=user-switcher-label]').textContent();
      assert(shown && !shown.includes('Sophie'), 'still the first user: ' + shown);
    });
  } finally {
    await browser.close();
  }
  report.finish();
});

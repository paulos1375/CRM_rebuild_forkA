// End-to-end test of the appearance settings (spec/05, "Appearance"): the picker in Settings, the
// theme and the five options applied at once and kept in a cookie, the same look after a reload,
// the active page marked in the header, a damaged cookie, and the status colours staying the same
// in every theme. It writes no records.
//
// It needs the dev server running (npm run dev) and the seed data loaded. Needs only the app,
// no database access, but the helper file reads .env.local variables, so load them:
//
//   set -a; . ./.env.local; set +a
//   node .claude/skills/playwright-skill/run.js scripts/e2e-appearance.js
const { engine, BASE, assert, createReport, run } = require('./lib/e2e-helpers');

const report = createReport('e2e-appearance');
const { step } = report;

run(async () => {
  const browser = await engine.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    report.watch(page);
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));

    const html = (name) => page.evaluate((n) => document.documentElement.dataset[n], name);
    const css = (selector, prop) => page.locator(selector).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);
    const cookie = async () => {
      const c = (await context.cookies()).find((x) => x.name === 'crm_appearance');
      return c ? JSON.parse(decodeURIComponent(c.value)) : null;
    };
    // A theme's radio is named by its label and description, for example "Mono Black and white".
    const themeNames = { 'Mono': 'Mono Black and white', 'Slate': 'Slate Grey-blue, navy' };
    const radio = (group, label) =>
      group === 'Theme'
        ? page.getByRole('radio', { name: themeNames[label] || label })
        : page.getByRole('group', { name: group }).getByLabel(label, { exact: true });
    const overdueColour = async () => {
      await page.goto(BASE + '/opportunities', { waitUntil: 'networkidle' });
      return page.getByText('(overdue)').first().evaluate((el) => getComputedStyle(el).color);
    };

    await step('the default look is Mono with standard options, and nothing is stored yet', async () => {
      await page.goto(BASE + '/settings', { waitUntil: 'networkidle' });
      assert((await html('theme')) === 'mono', 'theme ' + (await html('theme')));
      assert((await html('radius')) === 'standard' && (await html('density')) === 'standard', 'options');
      assert((await cookie()) === null, 'a cookie exists before any choice');
      await page.getByRole('heading', { name: 'Appearance' }).waitFor();
      assert(await radio('Theme', 'Mono').isChecked(), 'Mono is not selected');
    });

    const baseOverdue = await overdueColour();
    await page.goto(BASE + '/settings', { waitUntil: 'networkidle' });

    await step('choosing a theme applies it at once and stores it in the cookie', async () => {
      await page.getByRole('group', { name: 'Theme' }).getByText('Ocean', { exact: true }).click();
      assert((await html('theme')) === 'ocean', 'attribute not set');
      assert((await cookie()).theme === 'ocean', 'cookie not set');
      assert((await css('html', '--brand')).trim().length > 0, 'brand colour missing');
      const button = await page.getByRole('button', { name: 'Add proposition' }).evaluate((el) => getComputedStyle(el).backgroundColor);
      assert(!/^lab\(\d(\.\d+)? 0 0\)$/.test(button.trim()), 'buttons are still black: ' + button);
    });

    await step('the theme survives a reload, on every page', async () => {
      await page.goto(BASE + '/companies', { waitUntil: 'networkidle' });
      assert((await html('theme')) === 'ocean', 'lost after navigation');
      await page.reload({ waitUntil: 'networkidle' });
      assert((await html('theme')) === 'ocean', 'lost after reload');
    });

    await step('the page you are on is marked in the header navigation', async () => {
      const nav = page.getByRole('navigation', { name: 'Main navigation' });
      await nav.getByRole('link', { name: 'Companies', exact: true }).waitFor();
      const current = nav.locator('a[aria-current="page"]');
      await current.first().waitFor();
      assert((await current.count()) === 1, 'more than one current link');
      assert((await current.first().textContent()).trim() === 'Companies', 'wrong link is marked');
    });

    await step('each option changes the page: corners, density, tint, striped rows and font', async () => {
      await page.goto(BASE + '/settings', { waitUntil: 'networkidle' });
      await radio('Corners', 'Round').check({ force: true });
      assert(parseFloat(await css('html', '--radius')) === 1, 'round corners');
      await radio('Corners', 'Square').check({ force: true });
      assert(parseFloat(await css('html', '--radius')) === 0.25, 'square corners: ' + (await css('html', '--radius')));

      await radio('Page background', 'Light tint').check({ force: true });
      const tinted = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      await radio('Page background', 'Plain white').check({ force: true });
      const plain = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      assert(tinted !== plain, 'the tint does not change the background');

      await radio('Font', 'Inter').check({ force: true });
      assert((await css('html', 'font-family')).includes('Inter') || (await css('html', 'font-family')).includes('inter'), 'font');

      await radio('Density', 'Compact').check({ force: true });
      await radio('Table style', 'Striped rows').check({ force: true });
      await page.goto(BASE + '/opportunities', { waitUntil: 'networkidle' });
      const compact = await page.locator('[data-slot="table-cell"]').first().evaluate((el) => parseFloat(getComputedStyle(el).paddingTop));
      await page.goto(BASE + '/settings', { waitUntil: 'networkidle' });
      await radio('Density', 'Comfortable').check({ force: true });
      await page.goto(BASE + '/opportunities', { waitUntil: 'networkidle' });
      const comfortable = await page.locator('[data-slot="table-cell"]').first().evaluate((el) => parseFloat(getComputedStyle(el).paddingTop));
      assert(compact < comfortable, `compact ${compact}px is not less than comfortable ${comfortable}px`);
      const rows = page.locator('[data-slot="table-body"] [data-slot="table-row"]');
      assert((await rows.count()) >= 2, 'need two rows');
      const [odd, even] = await Promise.all([0, 1].map((i) => rows.nth(i).evaluate((el) => getComputedStyle(el).backgroundColor)));
      assert(odd !== even, 'rows are not striped');
    });

    await step('Mono Contrast has a black header with white text', async () => {
      await page.goto(BASE + '/settings', { waitUntil: 'networkidle' });
      await page.getByRole('group', { name: 'Theme' }).getByText('Mono Contrast', { exact: true }).click();
      const header = page.locator('header.app-header');
      const bg = await header.evaluate((el) => getComputedStyle(el).backgroundColor);
      const fg = await header.evaluate((el) => getComputedStyle(el).color);
      // The browser reports the colour as lab(L a b), L from 0 (black) to 100 (white).
      const lightness = (c) => parseFloat(c.match(/\(([\d.]+)/)[1]);
      assert(lightness(bg) < 10, 'header is not black: ' + bg);
      assert(lightness(fg) > 90, 'header text is not white: ' + fg);
    });

    await step('status colours are the same in every theme', async () => {
      for (const theme of ['Plum', 'Forest', 'Sunset', 'Slate', 'Teal', 'Mono Contrast']) {
        await page.goto(BASE + '/settings', { waitUntil: 'networkidle' });
        await page.getByRole('group', { name: 'Theme' }).getByText(theme, { exact: true }).click();
        const colour = await overdueColour();
        assert(colour === baseOverdue, `${theme}: overdue is ${colour}, Mono has ${baseOverdue}`);
      }
    });

    await step('Reset puts everything back to Mono with standard options', async () => {
      await page.goto(BASE + '/settings', { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Reset to Mono' }).click();
      const c = await cookie();
      assert(c.theme === 'mono' && c.radius === 'standard' && c.density === 'standard' && c.bg === 'plain' && c.table === 'plain' && c.font === 'geist', JSON.stringify(c));
      assert((await html('theme')) === 'mono' && (await html('font')) === 'geist', 'page not reset');
    });

    await step('a damaged or tampered cookie falls back to the default look and breaks nothing', async () => {
      for (const value of ['%7Bnot-json', encodeURIComponent('{"theme":"x\\"><script>","radius":"triangle"}'), encodeURIComponent('[1]')]) {
        await context.addCookies([{ name: 'crm_appearance', value, url: BASE }]);
        await page.goto(BASE + '/settings', { waitUntil: 'networkidle' });
        assert((await html('theme')) === 'mono' && (await html('radius')) === 'standard', 'did not fall back for ' + value);
        await page.getByRole('heading', { name: 'Appearance' }).waitFor();
      }
    });

    await step('the picker works with the keyboard', async () => {
      await context.clearCookies({ name: 'crm_appearance' });
      await page.goto(BASE + '/settings', { waitUntil: 'networkidle' });
      await radio('Theme', 'Mono').focus();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowRight');
      assert((await html('theme')) === 'slate', 'arrow keys: ' + (await html('theme')));
    });

    await step('no page errors', async () => { assert(errors.length === 0, errors.join(' | ')); });
  } catch (e) {
    report.fail('setup', e.message);
  } finally {
    await browser.close();
  }
  report.finish();
});

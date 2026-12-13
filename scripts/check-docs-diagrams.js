// Checks that every Mermaid diagram in docs/*.md, spec/*.md, spec/processes/*.md and README.md parses and renders.
// It renders them in a headless browser with Mermaid 11 from the jsdelivr CDN (pinned version),
// so it needs internet access. It exits with 1 when a diagram fails.
//
//   node .claude/skills/playwright-skill/run.js scripts/check-docs-diagrams.js
//
// SHOTS=1 also saves each diagram as screenshots/docs-<file>-<n>.png, to look at them.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const MERMAID = 'https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.esm.min.mjs';

function blocksOf(file) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  const blocks = [];
  let current = null;
  lines.forEach((text, index) => {
    const trimmed = text.trim();
    if (current) {
      if (trimmed === '```') {
        blocks.push({ file, line: current.line, code: current.code.join('\n') });
        current = null;
      } else {
        current.code.push(text);
      }
    } else if (trimmed === '```mermaid') {
      current = { line: index + 2, code: [] };
    }
  });
  return blocks;
}

(async () => {
  const mdIn = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => f.endsWith('.md')).map((f) => path.join(dir, f));
  const files = [...mdIn('docs'), ...mdIn('spec'), ...mdIn('spec/processes'), 'README.md'].filter((f) => fs.existsSync(f));
  const blocks = files.flatMap(blocksOf);
  console.log(`${blocks.length} diagrams in ${files.length} files`);

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  await page.setContent('<html><body style="background:white;font-family:sans-serif"><div id="out"></div></body></html>');
  await page.addScriptTag({
    type: 'module',
    content: `import mermaid from '${MERMAID}'; mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' }); window.mermaidReady = mermaid;`,
  });
  await page.waitForFunction(() => window.mermaidReady, null, { timeout: 60000 });

  let failures = 0;
  for (const [n, b] of blocks.entries()) {
    const result = await page.evaluate(async ({ code, n }) => {
      try {
        const { svg } = await window.mermaidReady.render('diagram' + n, code);
        document.getElementById('out').innerHTML = svg;
        return { ok: true };
      } catch (e) {
        return { ok: false, error: String(e && e.message ? e.message : e).split('\n').slice(0, 4).join(' | ') };
      }
    }, { code: b.code, n });
    const label = `${path.basename(b.file)}:${b.line}`;
    if (result.ok) {
      console.log(`PASS  ${label}`);
      if (process.env.SHOTS) {
        fs.mkdirSync('screenshots', { recursive: true });
        await page.locator('#out svg').first().screenshot({ path: `screenshots/docs-${path.basename(b.file, '.md')}-${n + 1}.png` });
      }
    } else {
      failures += 1;
      console.log(`FAIL  ${label}  ${result.error}`);
    }
  }
  await browser.close();
  console.log(`\n${blocks.length - failures} rendered, ${failures} failed`);
  process.exit(failures ? 1 : 0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});

// Regenerates the screenshots in docs/images/ (used by the README and the
// website) from the running application, so they always show the real UI.
//
// Needs a running API and worker with the seeded demo data:
//   npm run db:seed && npm run worker   (and, in another terminal, npm start)
//   node scripts/capture-screenshots.js [baseUrl]     default http://localhost:3000
//
// Uses Playwright's Chromium (a dev dependency): npx playwright install chromium
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const base = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '');
const out = (name) => fileURLToPath(new URL(`../docs/images/${name}`, import.meta.url));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, deviceScaleFactor: 1 });

await page.goto(`${base}/#/login`);
await page.getByLabel('Email').fill('aarav.mehta@theredarmy.test');
await page.getByLabel('Password').fill('theRedArmy-demo');
await page.getByRole('button', { name: 'Log in' }).click();
await page.getByRole('heading', { name: 'Projects' }).waitFor();
await page.getByRole('link', { name: 'Monsoon Market — Customer Support' }).first().click();
await page.getByRole('heading', { name: 'Run history' }).waitFor();

// Wait for the worker to finish both seeded runs.
for (let i = 0; i < 90; i++) {
  const busy = await page.locator('tbody .badge', { hasText: /Queued|Running/ }).count();
  if (!busy) break;
  await page.waitForTimeout(1000);
  await page.reload();
  await page.getByRole('heading', { name: 'Run history' }).waitFor();
}
// Cropped to the content: the seeded project has only two runs.
await page.screenshot({ path: out('runs.png'), clip: { x: 0, y: 0, width: 1280, height: 470 } });

await page
  .getByRole('link', { name: /^[0-9a-f]{8}$/ })
  .first()
  .click();
await page.getByText('Gate failed', { exact: true }).waitFor();
// Open one failing case so the screenshot shows the checks, prompt and output.
await page.locator('summary', { hasText: 'duplicate-upi-payment' }).click();
await page.screenshot({ path: out('run-detail.png'), fullPage: true });

await page.getByRole('link', { name: 'Compare with baseline' }).click();
await page.locator('article.cmp-case').first().waitFor();
await page.setViewportSize({ width: 1280, height: 1000 });
await page.screenshot({ path: out('compare.png') });

await browser.close();
console.log('Wrote docs/images/runs.png, run-detail.png and compare.png');

// AVIF copies for the website (about a third of the PNG size). macOS's sips
// can encode AVIF; elsewhere the website falls back to the PNGs.
if (process.platform === 'darwin') {
  for (const name of ['runs', 'run-detail', 'compare']) {
    execFileSync(
      'sips',
      ['-s', 'format', 'avif', '-s', 'formatOptions', '80', out(`${name}.png`), '--out', out(`${name}.avif`)],
      {
        stdio: 'ignore',
      },
    );
  }
  console.log('Wrote AVIF copies with sips');
} else {
  console.log('Skipped AVIF copies (needs macOS sips); the website will use the PNGs');
}

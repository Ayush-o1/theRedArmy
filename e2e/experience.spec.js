// First-run experience, accessibility and keyboard behaviour, through the
// real UI against a real API and worker.
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectNoAxeViolations(page, name) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const summary = violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
  expect(summary, `axe violations on ${name}`).toEqual([]);
  // In CI's Firefox, the page process crashed at the first heavy DOM update
  // after an axe scan of the same document (reproduced on four runs, with
  // axe in both standard and legacy mode; never after a fresh load, never
  // without axe, never in Chromium or WebKit). A reload keeps the route and
  // the session and gives the rest of the test a fresh document.
  if (page.context().browser()?.browserType().name() === 'firefox') {
    await page.reload();
    await page.waitForLoadState('networkidle');
  }
}

async function signUp(page, name) {
  await page.goto('/#/signup');
  await page.getByLabel('Name').fill(name);
  await page
    .getByLabel('Email')
    .fill(`${name.toLowerCase().replace(/\s+/g, '.')}.${Date.now()}@theredarmy.test`);
  await page.getByLabel('Password').fill('a long enough password');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible();
}

test('the example project shows a real regression, and every page passes axe', async ({ page }) => {
  test.setTimeout(120_000);
  const consoleErrors = [];
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));

  await page.goto('/#/login');
  await expect(page).toHaveTitle('Log in · theRedArmy');
  await expectNoAxeViolations(page, 'login');

  await signUp(page, 'Meera Pillai');
  await expect(page).toHaveTitle('Projects · theRedArmy');
  await expectNoAxeViolations(page, 'projects (empty)');

  await page.getByRole('button', { name: 'Create the example project' }).click();
  await expect(page.getByRole('heading', { name: 'Runs' })).toBeVisible({ timeout: 20_000 });
  await expect(page).toHaveTitle('Runs · Monsoon Market — Customer Support · theRedArmy');

  // Both runs (v1, then v2 against v1) execute on the worker.
  await expect(async () => {
    await page.reload();
    await expect(page.locator('tbody tr')).toHaveCount(2);
    await expect(page.locator('tbody').getByText('All passed')).toBeVisible({ timeout: 1000 });
    await expect(page.locator('tbody').getByText('7 not passing')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 90_000, intervals: [2000] });
  await expectNoAxeViolations(page, 'runs');

  await page
    .getByRole('link', { name: /^[0-9a-f]{8}$/ })
    .first()
    .click();
  await expect(page.getByText('Gate failed', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Regressed (7)' })).toBeVisible();
  await expect(page.getByText('Regressed', { exact: true })).toHaveCount(7);
  await expectNoAxeViolations(page, 'run detail');

  await page.getByRole('link', { name: 'Compare with baseline' }).click();
  await expect(page.getByText('7 regressed')).toBeVisible();
  await expect(page.locator('article.cmp-case')).toHaveCount(7);
  await page.getByRole('button', { name: /Show 1 case that passed in both runs/ }).click();
  await expect(page.locator('article.cmp-case')).toHaveCount(8);
  await expectNoAxeViolations(page, 'compare');

  for (const section of ['Prompts', 'Test suites', 'Providers', 'Settings & CI']) {
    await page.getByRole('link', { name: section, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: section })).toBeVisible();
    await expectNoAxeViolations(page, section);
  }

  expect(consoleErrors).toEqual([]);
});

test('keyboard: skip link, focus after navigation, visible filters', async ({ page, browserName }) => {
  await signUp(page, 'Farhan Qureshi');
  await page.getByLabel('Project name').fill('Keyboard project');
  await page.getByRole('button', { name: 'Create project' }).click();
  await expect(page.getByRole('heading', { name: 'Get started' })).toBeVisible();

  // On a fresh page load, the first Tab reaches the skip link, which moves
  // focus to the main content without changing the route.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Get started' })).toBeVisible();
  // Safari (WebKit) moves Tab between form controls only; Option+Tab reaches links.
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
  expect(page.url()).toMatch(/#\/p\/[0-9a-f-]+\/runs$/);

  // After in-app navigation, focus moves to the new page's heading.
  await page.getByRole('link', { name: 'Providers', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Providers' })).toBeFocused();
  await expect(page).toHaveTitle('Providers · Keyboard project · theRedArmy');
});

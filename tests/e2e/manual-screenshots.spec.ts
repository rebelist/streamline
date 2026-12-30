/**
 * Draws the screenshots of the user manual, with made-up data only. Run `npm run docs:screenshots`
 * after changing the interface.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron, type ElectronApplication, expect, type Locator, type Page, test } from '@playwright/test';

const root = resolve(import.meta.dirname, '../..');
const images = join(root, 'docs/manual/images');
/** The size the app opens at. */
const WIDTH = 1440;

let dataDirectory: string;
let app: ElectronApplication;
let page: Page;

test.skip(!process.env['STREAMLINE_SCREENSHOTS'], 'Only run to redraw the manual.');

test.beforeEach(async () => {
  dataDirectory = mkdtempSync(join(tmpdir(), 'streamline-manual-'));
  app = await _electron.launch({
    args: ['.'],
    cwd: root,
    env: { ...process.env, STREAMLINE_TEST_MODE: '1', STREAMLINE_USER_DATA: dataDirectory },
  });
  page = await app.firstWindow();
  await height(860);
});

test.afterEach(async () => {
  await app.close();
  rmSync(dataDirectory, { recursive: true, force: true });
});

const height = (value: number) => page.setViewportSize({ width: WIDTH, height: value });

/** Waits for charts and drawers to finish moving. */
const settle = () => page.waitForTimeout(900);

async function shot(name: string, target?: Locator): Promise<void> {
  await settle();
  const options = { path: join(images, `${name}.png`), scale: 'css' as const };
  await (target ? target.screenshot(options) : page.screenshot(options));
}

/** Puts numbered dots on parts of the screen, which the text of the manual refers to. */
async function number(targets: Locator[]): Promise<() => Promise<void>> {
  for (const [index, target] of targets.entries()) {
    const box = await target.boundingBox();
    expect(box).not.toBeNull();
    await page.evaluate(
      ({ x, y, label }) => {
        const dot = document.createElement('div');
        dot.className = 'manual-dot';
        dot.textContent = label;
        Object.assign(dot.style, {
          position: 'fixed',
          left: `${Math.max(2, x - 11)}px`,
          top: `${Math.max(2, y - 11)}px`,
          width: '24px',
          height: '24px',
          borderRadius: '12px',
          background: '#ffd54a',
          color: '#17130a',
          font: '700 13px/24px system-ui',
          textAlign: 'center',
          boxShadow: '0 0 0 2px #17130a, 0 2px 8px rgba(0,0,0,.6)',
          zIndex: '1000',
          pointerEvents: 'none',
        });
        document.body.append(dot);
      },
      { x: box?.x ?? 0, y: box?.y ?? 0, label: String(index + 1) },
    );
  }
  return () => page.evaluate(() => document.querySelectorAll('.manual-dot').forEach((dot) => dot.remove()));
}

const goTo = (name: 'Dashboard' | 'Sprints' | 'Settings') =>
  page.getByRole('navigation').getByRole('button', { name }).click();

const button = (name: string) => page.getByRole('button', { name, exact: true });
const widget = (name: string) => page.getByRole('region', { name, exact: true });
const drawer = (name: string) => page.getByRole('dialog', { name, exact: true });

test('welcome, dashboard and sprints', async () => {
  await shot('welcome');
  await button('Explore with demo data').click();
  await expect(page.getByTestId('kpi-throughput')).not.toHaveText('–');

  await settle();
  // The same view without numbers is the picture in the main README.
  await page.screenshot({ path: join(root, 'docs/images/dashboard.png'), scale: 'css' });
  const clear = await number([
    page.getByLabel('Team', { exact: true }),
    button('2W'),
    page.getByLabel('Group by'),
    page.getByLabel('Ticket type'),
    button('Check tickets'),
    button('Choose metrics'),
    page.getByTestId('kpi-cycleTime').locator('xpath=..'),
    widget('Cycle Time'),
  ]);
  await shot('dashboard');
  await clear();

  await shot('widget-cycle-time', widget('Cycle Time'));

  await widget('Cycle Time').getByRole('button', { name: 'Details' }).click();
  await shot('details');
  await page.keyboard.press('Escape');

  await widget('Cycle Time').getByRole('button', { name: 'Expand Cycle Time' }).click();
  await height(1290);
  await shot('metric-page');
  await page.keyboard.press('Escape');
  await height(860);

  await button('Choose metrics').click();
  await shot('choose-metrics');
  await page.getByRole('checkbox', { name: 'Time in Status', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Change Lead Time', exact: true }).check();
  await button('Close').click();

  for (const [title, name] of [
    ['Work Item Age', 'widget-work-item-age'],
    ['Time in Status', 'widget-time-in-status'],
  ] as const) {
    await widget(title).scrollIntoViewIfNeeded();
    await shot(name, widget(title));
  }

  await height(1400);
  await button('Check tickets').click();
  await expect(drawer('Tickets to check').getByRole('listitem').first()).toBeVisible();
  await shot('check-tickets');
  await page.keyboard.press('Escape');
  await height(860);

  await goTo('Sprints');
  await page.getByRole('complementary').getByRole('button', { name: /Sprint/ }).nth(1).click();
  await height(1100);
  await shot('sprints');
});

test('settings, filled in with example values', async () => {
  await button('Set up my connections').click();
  await height(1000);

  const examples = {
    Jira: 'https://jira.example.com',
    GitLab: 'https://gitlab.com',
    PagerDuty: 'https://api.pagerduty.com',
  };
  for (const [source, address] of Object.entries(examples)) {
    const card = page.getByRole('region', { name: `${source} connection` });
    await card.getByLabel('Server address').fill(address);
    await card.getByLabel('API token').fill('example-token');
  }
  await page.getByRole('heading', { name: 'Settings' }).click();
  await shot('settings-connections', page.getByRole('region', { name: 'Jira connection' }).locator('xpath=..'));

  await button('Add team').click();
  const form = page.getByRole('form', { name: 'Team', exact: true });
  const fields: [string, string][] = [
    ['Team name', 'Rocket'],
    ['Project key', 'SHOP'],
    ['Board ID', '123'],
    ['Team value', 'Rocket'],
    ['In-progress statuses', 'In Progress, Code Review, Testing'],
    ['Projects', 'my-company/web/shop\nmy-company/web/checkout'],
    ['Ignored reviewers', 'review-helper'],
    ['Service IDs', 'PABC123, PDEF456'],
    ['Priorities that count', 'P1, P2'],
  ];
  for (const [label, value] of fields) {
    await form.getByLabel(label, { exact: true }).fill(value);
  }
  await height(1700);
  await page.getByRole('heading', { name: 'Settings' }).click();
  await shot('settings-team', form);
  await form.getByRole('button', { name: 'Cancel' }).click();

  const general = page.getByRole('form', { name: 'Working time and sync' });
  // The time zone of whoever draws the pictures is of no use to the reader.
  await general.getByLabel('Time zone').fill('Europe/Berlin');
  await page.getByRole('heading', { name: 'Settings' }).click();
  await shot('settings-working-time', general);
});

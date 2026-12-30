import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { _electron, type ElectronApplication, expect, type Page, test } from '@playwright/test';
import { type FakeServices, GOOD_TOKEN, startFakeServices } from '../helpers/fake-services';

const root = resolve(import.meta.dirname, '../..');
const screens = join(root, 'test-results/screens');

let dataDirectory: string;
let app: ElectronApplication;
let page: Page;
let problems: string[];

async function launch(): Promise<void> {
  app = await _electron.launch({
    args: ['.'],
    cwd: root,
    env: { ...process.env, STREAMLINE_TEST_MODE: '1', STREAMLINE_USER_DATA: dataDirectory },
  });
  page = await app.firstWindow();
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  page.on('pageerror', (error) => problems.push(error.message));
}

test.beforeEach(async () => {
  problems = [];
  dataDirectory = mkdtempSync(join(tmpdir(), 'streamline-e2e-'));
  await launch();
});

test.afterEach(async () => {
  await app.close();
  rmSync(dataDirectory, { recursive: true, force: true });
  expect(problems).toEqual([]);
});

const openDemo = async () => {
  await page.getByRole('button', { name: 'Explore with demo data' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(page.getByTestId('kpi-throughput')).not.toHaveText('–');
};

const goTo = (name: 'Dashboard' | 'Sprints' | 'Settings') =>
  page.getByRole('navigation').getByRole('button', { name }).click();

test('the window gives web content no access to Node', async () => {
  const access = await page.evaluate(() => ({
    require: typeof (window as unknown as Record<string, unknown>)['require'],
    process: typeof (window as unknown as Record<string, unknown>)['process'],
    api: Object.keys(window.streamline).includes('sync'),
  }));

  expect(access).toEqual({ require: 'undefined', process: 'undefined', api: true });
  await page.screenshot({ path: join(screens, 'welcome.png') });
});

test('demo data fills the dashboard, and the date range changes it', async () => {
  await openDemo();
  await expect(page.getByRole('img', { name: 'Cycle Time chart', exact: true })).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(screens, 'dashboard.png') });

  await page.getByRole('region', { name: 'Rework Rate', exact: true }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(screens, 'engineering.png') });

  const ninetyDays = await page.getByTestId('kpi-throughput').innerText();
  await page.getByRole('button', { name: '12M', exact: true }).click();
  await expect(page.getByTestId('kpi-throughput')).not.toHaveText(ninetyDays);

  await page.getByRole('button', { name: 'Custom' }).click();
  await page.getByLabel('Group by').selectOption('sprint');
  await expect(page.getByLabel('From', { exact: true })).toBeVisible();

  await page.getByRole('region', { name: 'Cycle Time', exact: true }).getByRole('button', { name: 'Details' }).click();
  await expect(page.getByRole('dialog', { name: 'Cycle Time', exact: true }).getByRole('listitem').first()).toBeVisible();
  await page.screenshot({ path: join(screens, 'details.png') });
  await page.keyboard.press('Escape');

  await page.getByRole('region', { name: 'Throughput', exact: true }).scrollIntoViewIfNeeded();
  await page.getByRole('img', { name: 'Throughput chart', exact: true }).click();
  await expect(page.getByRole('dialog', { name: /^Throughput · / })).toBeVisible();
});

test('a metric opens on its own page with an explanation, without changing the dashboard', async () => {
  await openDemo();
  const widget = page.getByRole('region', { name: 'Cycle Time', exact: true });
  await expect(widget).toContainText('How long a ticket takes once someone starts working on it.');

  await widget.getByRole('button', { name: 'How Cycle Time is calculated' }).hover();
  await expect(widget.getByRole('tooltip')).toBeVisible();
  await page.screenshot({ path: join(screens, 'tooltip.png') });

  await widget.getByRole('button', { name: 'Expand Cycle Time' }).click();
  const full = page.getByRole('dialog', { name: 'Cycle Time page' });
  await expect(full.getByRole('img', { name: 'Cycle Time large chart' })).toBeVisible();
  await expect(full.getByRole('region', { name: 'What it does not tell you' })).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(screens, 'metric-page.png') });

  await full.getByRole('button', { name: '30D', exact: true }).click();
  await full.getByRole('button', { name: 'Details' }).click();
  await expect(page.getByRole('dialog', { name: 'Cycle Time', exact: true })).toBeVisible();
  // Escape closes the details first, and only then the page.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Cycle Time', exact: true })).toHaveCount(0);
  await expect(full).toBeVisible();

  await full.getByRole('region', { name: 'Read it together with' }).getByRole('button', { name: 'Throughput' }).click();
  await expect(page.getByRole('dialog', { name: 'Throughput page' })).toBeVisible();
  await page.keyboard.press('Escape');

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '90D', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('dropdowns are drawn by the app, and a typed date is applied once it is complete', async () => {
  await openDemo();

  await page.getByLabel('Group by').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(screens, 'dropdown.png') });
  await page.keyboard.press('Escape');
  await page.getByLabel('Team', { exact: true }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(screens, 'dropdown-team.png') });
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Custom' }).click();
  const from = page.getByLabel('From', { exact: true });
  await from.focus();
  await page.keyboard.type('01012026', { delay: 40 });
  await expect(from).toHaveValue('2026-01-01');
  await expect(page.getByTestId('kpi-throughput')).not.toHaveText('–');
});

test('time in status, change lead time and the old ticket line are shown', async () => {
  await openDemo();
  await page.getByRole('button', { name: 'Choose metrics' }).click();
  await page.getByRole('checkbox', { name: 'Time in Status', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Change Lead Time', exact: true }).check();
  await page.getByRole('button', { name: 'Close' }).click();

  for (const title of ['Time in Status', 'Change Lead Time']) {
    await expect(page.getByRole('img', { name: `${title} chart`, exact: true })).toBeVisible();
  }
  await page.getByRole('region', { name: 'Change Lead Time', exact: true }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(screens, 'new-metrics.png') });

  await page.getByRole('region', { name: 'Work Item Age', exact: true }).getByRole('button', { name: /^Expand/ }).click();
  await expect(page.getByRole('dialog', { name: 'Work Item Age page' })).toContainText('Over the usual');
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(screens, 'age-line.png') });
});

test('tickets with unusual histories are listed for the team to check', async () => {
  await openDemo();
  await page.getByRole('button', { name: '12M', exact: true }).click();
  await page.getByRole('button', { name: 'Check tickets' }).click();

  const drawer = page.getByRole('dialog', { name: 'Tickets to check' });
  await expect(drawer.getByRole('region', { name: 'Finished within minutes' })).toBeVisible();
  await expect(drawer.getByRole('region', { name: 'Sent back to waiting' })).toBeVisible();
  await page.screenshot({ path: join(screens, 'check-tickets.png') });
});

test('a ticket type narrows the ticket metrics, says which ignore it, and is remembered', async () => {
  await openDemo();
  const throughput = page.getByTestId('kpi-throughput');
  const all = await throughput.innerText();

  await page.getByLabel('Ticket type').selectOption('Bug');
  await expect(throughput).not.toHaveText(all);
  await expect(page.getByRole('region', { name: 'Deployment Frequency', exact: true })).toContainText(
    'Not filtered by ticket type',
  );
  const bugs = await throughput.innerText();
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(screens, 'ticket-type.png') });

  await app.close();
  await launch();

  await expect(page.getByLabel('Ticket type')).toHaveValue('Bug');
  await expect(page.getByTestId('kpi-throughput')).toHaveText(bugs);
  await page.getByLabel('Ticket type').selectOption('');
  await expect(page.getByTestId('kpi-throughput')).toHaveText(all);
});

test('the chosen metrics are remembered after a restart', async () => {
  await openDemo();
  await page.getByRole('button', { name: 'Choose metrics' }).click();
  await page.getByRole('checkbox', { name: 'Code Review Turnaround', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Lead Time', exact: true }).uncheck();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('region', { name: 'Code Review Turnaround', exact: true })).toBeVisible();

  await app.close();
  await launch();

  await expect(page.getByRole('region', { name: 'Code Review Turnaround', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Lead Time', exact: true })).toHaveCount(0);
});

test('sprints are listed by name with their details', async () => {
  await openDemo();
  await goTo('Sprints');
  await expect(page.getByRole('img', { name: 'Velocity chart' })).toBeVisible();

  await page.getByLabel('Search sprints').fill('Lantern');
  await page.getByRole('complementary').getByRole('button', { name: /Sprint Lantern/ }).click();

  const detail = page.getByRole('region', { name: 'Sprint Lantern', exact: true });
  await expect(detail.getByRole('group', { name: 'Velocity', exact: true })).toBeVisible();
  await expect(detail.getByRole('row').nth(1)).toBeVisible();
  await page.getByLabel('Search sprints').fill('');
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(screens, 'sprints.png') });
});

test('one press saves the settings, and the message goes away', async () => {
  await openDemo();
  await goTo('Settings');
  const form = page.getByRole('form', { name: 'Working time and sync' });

  await form.getByLabel('History to load (months)').fill('6');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByRole('status')).toContainText('Saved.');
  await form.scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(screens, 'saved.png') });
  await form.getByRole('button', { name: 'Dismiss message' }).click();
  await expect(form.getByRole('status')).toHaveCount(0);

  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form.getByRole('status')).toContainText('Saved.');
  await expect(form.getByRole('status')).toHaveCount(0, { timeout: 7000 });
  await expect(form.getByLabel('History to load (months)')).toHaveValue('6');
});

test.describe('with real connections', () => {
  let services: FakeServices;

  test.beforeEach(async () => {
    services = await startFakeServices();
  });
  test.afterEach(() => services.close());

  test('connects, syncs, and shows the results without exposing tokens', async () => {
    await page.getByRole('button', { name: 'Set up my connections' }).click();

    for (const source of ['Jira', 'GitLab', 'PagerDuty']) {
      const card = page.getByRole('region', { name: `${source} connection` });
      await card.getByLabel('Server address').fill(services.url);
      await card.getByLabel('API token').fill(GOOD_TOKEN);
      await card.getByRole('button', { name: 'Test' }).click();
      await expect(card.getByRole('status')).toContainText('Connected');
      await card.getByRole('button', { name: 'Save' }).click();
      await expect(page.getByRole('region', { name: `${source} connection` }).getByText('Connected', { exact: true })).toBeVisible();
    }

    await page.getByRole('button', { name: 'Add team' }).click();
    const form = page.getByRole('form', { name: 'Team' });
    await form.getByLabel('Team name').fill('Rocket');
    await form.getByLabel('Project key').fill('SHOP');
    await form.getByLabel('Board ID').fill('533');
    await form.getByLabel('Projects', { exact: true }).fill('group/api');
    await form.getByLabel('Service IDs').fill('PSVC1');
    await page.screenshot({ path: join(screens, 'settings.png') });
    await form.getByRole('button', { name: 'Save team' }).click();
    await expect(form).toHaveCount(0);

    // Nothing is downloaded until asked for.
    expect(services.requestsTo('/search')).toHaveLength(0);
    await page.getByRole('button', { name: 'Sync now' }).click();
    await expect(page.getByRole('status').filter({ hasText: /^Synced / })).toBeVisible();

    await goTo('Dashboard');
    await expect(page.getByTestId('kpi-throughput')).toHaveText('2');
    await expect(page.getByTestId('kpi-recoveryTime')).toHaveText('2 h');

    await goTo('Sprints');
    await expect(page.getByRole('region', { name: 'Sprint Lantern', exact: true })).toBeHidden();
    await expect(page.getByRole('region', { name: 'Sprint Meteor', exact: true })).toBeVisible();

    await goTo('Settings');
    await expect(page.getByRole('region', { name: 'Jira connection' })).toBeVisible();
    const exposed = await page.evaluate(async () =>
      JSON.stringify([
        document.body.innerHTML,
        [...document.querySelectorAll('input')].map((input) => input.value),
        await window.streamline.getState(),
        await window.streamline.getSettings(),
        { ...localStorage },
      ]),
    );
    expect(exposed).not.toContain(GOOD_TOKEN);

    // Opening the app again shows the stored history without asking the services for anything.
    const requestsSoFar = services.requests.length;
    await app.close();
    await launch();
    await expect(page.getByTestId('kpi-throughput')).toHaveText('2');
    expect(services.requests).toHaveLength(requestsSoFar);
  });
});

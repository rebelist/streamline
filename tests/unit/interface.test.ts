import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../../src/renderer/components/category';
import { buildChartOption } from '../../src/renderer/components/chart-options';
import { applyLayout, inReadingOrder, toggleWidget } from '../../src/renderer/features/dashboard/layout';
import { toFormValues, toTeamConfig } from '../../src/renderer/features/settings/team-form-model';
import { velocityChart } from '../../src/renderer/features/sprints/sprint-chart';
import { resolveRange, today } from '../../src/renderer/lib/date-range';
import { changeSince, formatValue } from '../../src/renderer/lib/format';
import { teamConfigSchema } from '../../src/shared/schemas';
import { defaultTeamConfig } from '../../src/shared/team-defaults';
import type { SprintSummary } from '../../src/shared/types';
import { at } from '../fixtures/builders';

describe('date ranges', () => {
  it('counts both ends of a preset', () => {
    expect(resolveRange({ preset: '14d' }, '2026-12-28')).toEqual({ from: '2026-12-15', to: '2026-12-28' });
    expect(resolveRange({ preset: '6m' }, '2026-12-28')).toEqual({ from: '2026-06-29', to: '2026-12-28' });
    expect(resolveRange({ preset: '12m' }, '2028-02-29')).toEqual({ from: '2027-03-01', to: '2028-02-29' });
  });

  it('puts a reversed custom range in order', () => {
    expect(resolveRange({ preset: 'custom', from: '2026-05-10', to: '2026-05-01' }, '2026-12-28')).toEqual({
      from: '2026-05-01',
      to: '2026-05-10',
    });
  });

  it('uses the date in the chosen time zone', () => {
    const lateEvening = at('2026-12-28T23:30Z');

    expect(today('Europe/Berlin', lateEvening)).toBe('2026-12-29');
    expect(today('America/New_York', lateEvening)).toBe('2026-12-28');
  });
});

describe('number formatting', () => {
  it('shows units and missing values', () => {
    expect(formatValue(3.25, 'workDays')).toBe('3.3 d');
    expect(formatValue(41.6, 'percent')).toBe('41.6%');
    expect(formatValue(12, 'count')).toBe('12');
    expect(formatValue(null, 'hours')).toBe('–');
  });

  it('only compares when there is something to compare with', () => {
    expect(changeSince(6, 4)).toBe(50);
    expect(changeSince(6, 0)).toBeNull();
    expect(changeSince(null, 4)).toBeNull();
  });
});

describe('dashboard layout', () => {
  const widgets = toggleWidget(toggleWidget([], 'cycleTime'), 'throughput');

  it('adds widgets below the others and removes them again', () => {
    expect(widgets.map((widget) => [widget.metric, widget.y])).toEqual([
      ['cycleTime', 0],
      ['throughput', 8],
    ]);
    expect(toggleWidget(widgets, 'cycleTime').map((widget) => widget.metric)).toEqual(['throughput']);
  });

  it('reports a change only when something moved', () => {
    const layout = widgets.map(({ metric, ...position }) => ({ i: metric, ...position }));

    expect(applyLayout(widgets, layout)).toBeNull();
    const moved = applyLayout(widgets, [{ ...layout[0]!, x: 6 }, layout[1]!]);
    expect(moved?.[0]).toMatchObject({ metric: 'cycleTime', x: 6 });
    expect(inReadingOrder([...widgets].reverse()).map((widget) => widget.metric)).toEqual(['cycleTime', 'throughput']);
  });
});

describe('charts', () => {
  it('turns a ranking on its side', () => {
    const option = buildChartOption(
      { kind: 'ranking', unit: 'workDays', categories: ['SHOP-1'], series: [{ name: 'Age', values: [4] }] },
      CATEGORIES.Flow.chartColors,
    );

    expect(option.yAxis).toMatchObject({ type: 'category', inverse: true });
    expect(option.series[0]).toMatchObject({ type: 'bar', itemStyle: { color: '#86efac' } });
  });

  it('gives each metric group its own color', () => {
    const colors = Object.values(CATEGORIES).map((category) => category.chartColors[0]);

    expect(new Set(colors).size).toBe(2);
  });

  it('compares committed and completed points, or ticket counts without estimates', () => {
    const sprint = (name: string, points: number): SprintSummary => ({
      id: 1,
      name,
      goal: '',
      state: 'closed',
      startedAt: null,
      endsAt: null,
      completedAt: null,
      committed: { count: 5, points: points * 2 },
      completed: { count: 4, points },
      carryOver: { count: 1, points: 0 },
      added: { count: 0, points: 0 },
      velocity: points,
      predictability: 80,
      medianCycleTime: null,
    });

    expect(velocityChart([sprint('New', 8), sprint('Old', 5)])).toMatchObject({
      categories: ['Old', 'New'],
      series: [{ values: [10, 16] }, { name: 'Completed points', values: [5, 8] }],
    });
    expect(velocityChart([sprint('Unestimated', 0)]).series[1]).toEqual({ name: 'Completed', values: [4] });
  });
});

describe('team form', () => {
  it('turns text back into a valid team', () => {
    const config = defaultTeamConfig('Rocket');
    config.jira.boardId = 533;
    config.gitlab.projects = ['group/api', 'group/web'];
    const values = toFormValues(config);

    expect(teamConfigSchema.parse(toTeamConfig(values))).toEqual(config);
    expect(toTeamConfig({ ...values, boardId: '', doneStatuses: 'Done,  Closed ,Done' }).jira).toMatchObject({
      boardId: null,
      doneStatuses: ['Done', 'Closed'],
    });
  });
});

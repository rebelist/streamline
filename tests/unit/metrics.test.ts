import { describe, expect, it } from 'vitest';
import { calculateMetric } from '../../src/domain/metrics';
import { failedDeployments } from '../../src/domain/metrics/engineering';
import { sprintPeriods } from '../../src/domain/periods';
import { METRIC_IDS } from '../../src/shared/metrics';
import { at, deployment, incident, mergeRequest, metricContext, sprint, ticket } from '../fixtures/builders';

const done = (key: string, started: string, completed: string, extra = {}) =>
  ticket(
    key,
    [
      [started, 'In Progress'],
      [completed, 'Done'],
    ],
    extra,
  );

describe('flow metrics', () => {
  const tickets = [
    done('A-1', '2025-05-06T09:00Z', '2025-05-06T17:00Z'),
    done('A-2', '2025-05-12T09:00Z', '2025-05-14T17:00Z'),
    // Completed before the selected range.
    done('A-0', '2025-04-28T09:00Z', '2025-04-29T17:00Z', { createdAt: at('2025-04-28T09:00Z') }),
  ];

  it('reports the median cycle time and compares it with the previous period', () => {
    const result = calculateMetric('cycleTime', metricContext({ tickets }));

    expect(result.headline).toBe(2);
    expect(result.previous).toBe(2);
    expect(result.chart.categories).toHaveLength(2);
    expect(result.chart.series[0]?.values).toEqual([1, 3]);
  });

  it('measures lead time from creation', () => {
    const result = calculateMetric('leadTime', metricContext({ tickets: tickets.slice(0, 2) }));

    // Created Monday 5 May 09:00: two working days for A-1, eight for A-2.
    expect(result.chart.series[0]?.values).toEqual([2, 8]);
  });

  it('counts throughput per period and links each ticket to its bar', () => {
    const result = calculateMetric('throughput', metricContext({ tickets }));

    expect(result.headline).toBe(2);
    expect(result.previous).toBe(1);
    expect(result.chart.series[0]?.values).toEqual([1, 1]);
    expect(result.records.map((record) => [record.key, record.bucket])).toEqual([
      ['A-2', 1],
      ['A-1', 0],
    ]);
  });

  it('follows sprint membership for sprint periods', () => {
    const context = metricContext({
      tickets: [
        // Finished just before the sprint officially started, but part of it.
        done('A-1', '2025-05-05T07:00Z', '2025-05-05T08:00Z', { createdAt: at('2025-05-05T07:00Z') }),
        done('A-2', '2025-05-12T09:00Z', '2025-05-14T17:00Z'),
      ],
    });
    context.periods = sprintPeriods([sprint()], [{ sprintId: 1, ticketKey: 'A-1' }], context.interval, context.now);

    const result = calculateMetric('throughput', context);

    expect(result.chart.categories).toEqual(['Sprint One']);
    expect(result.chart.series[0]?.values).toEqual([1]);
  });

  it('leaves a ticket finished after the sprint close time out of that sprint', () => {
    const context = metricContext({
      tickets: [done('A-1', '2025-05-15T09:00Z', '2025-05-16T14:30Z')],
      deployments: [deployment(1, '2025-05-16T14:30Z')],
    });
    const members = [{ sprintId: 1, ticketKey: 'A-1' }];
    const periods = (cutoff: string) => sprintPeriods([sprint()], members, context.interval, context.now, () => at(cutoff));

    context.periods = periods('2025-05-16T14:00Z');
    expect(calculateMetric('throughput', context).chart.series[0]?.values).toEqual([0]);
    // The close time is about finished tickets; releases of that afternoon still belong to the sprint.
    expect(calculateMetric('deploymentFrequency', context).chart.series[0]?.values).toEqual([1]);
    context.periods = periods('2025-05-16T15:00Z');
    expect(calculateMetric('throughput', context).chart.series[0]?.values).toEqual([1]);
  });

  it('rebuilds work in progress from status history', () => {
    const context = metricContext({
      tickets: [ticket('A-1', [['2025-05-12T09:00Z', 'In Progress']]), done('A-2', '2025-05-05T09:00Z', '2025-05-09T17:00Z')],
    });

    const result = calculateMetric('wip', context);

    // A-2 is active at the end of Monday to Thursday, A-1 at the end of all five days of week two.
    expect(result.chart.series[0]?.values).toEqual([0.8, 1]);
    expect(result.headline).toBeCloseTo(0.9);
    expect(result.secondary[0]?.value).toBe(1);
  });

  it('ranks the age of work that is still in progress', () => {
    const result = calculateMetric(
      'workItemAge',
      metricContext({
        now: '2025-05-07T17:00Z',
        tickets: [
          ticket('NEW-1', [['2025-05-07T09:00Z', 'In Progress']]),
          ticket('OLD-1', [['2025-05-05T09:00Z', 'In Progress']]),
          done('A-9', '2025-05-05T09:00Z', '2025-05-06T09:00Z'),
        ],
      }),
    );

    expect(result.chart.categories).toEqual(['OLD-1', 'NEW-1']);
    expect(result.chart.series[0]?.values).toEqual([3, 1]);
    expect(result.previous).toBeNull();
  });

  it('marks work that is older than recently finished tickets usually took', () => {
    const result = calculateMetric(
      'workItemAge',
      metricContext({
        now: '2025-05-09T17:00Z',
        tickets: [
          done('A-1', '2025-05-05T09:00Z', '2025-05-06T17:00Z'),
          ticket('OLD-1', [['2025-05-05T09:00Z', 'In Progress']]),
          ticket('NEW-1', [['2025-05-09T09:00Z', 'In Progress']]),
        ],
      }),
    );

    expect(result.chart.reference?.value).toBe(2);
    expect(result.secondary.find((item) => item.label === 'Over the usual')?.value).toBe(1);
  });

  it('shows where finished tickets spent their time, counting returns to an earlier status', () => {
    const tickets = [
      ticket('A-1', [
        ['2025-05-12T09:00Z', 'In Progress'],
        ['2025-05-13T09:00Z', 'Code Review'],
        ['2025-05-15T09:00Z', 'In Progress'],
        ['2025-05-16T09:00Z', 'Done'],
      ]),
    ];

    const result = calculateMetric('timeInStatus', metricContext({ tickets }));

    expect(result.chart.categories).toEqual(['In Progress', 'Code Review']);
    expect(result.chart.series[0]?.values).toEqual([2, 2]);
    expect(result.headline).toBe(4);
    expect(result.records.map((record) => record.bucket)).toEqual([0, 1]);
  });
});

describe('engineering metrics', () => {
  it('measures change lead time from the first commit to the deployment that carried it', () => {
    const merged = (iid: number, firstCommit: string, mergedAt: string) => ({
      ...mergeRequest(iid, firstCommit, null),
      firstCommitAt: at(firstCommit),
      mergedAt: at(mergedAt),
    });
    const context = metricContext({
      deployments: [deployment(1, '2025-05-12T10:00Z'), deployment(2, '2025-05-14T17:00Z')],
      mergeRequests: [
        merged(1, '2025-05-13T09:00Z', '2025-05-14T11:00Z'),
        // Merged before the first stored deployment, so it is unknown when it shipped.
        merged(2, '2025-05-06T09:00Z', '2025-05-07T09:00Z'),
        // Not deployed yet.
        merged(3, '2025-05-15T09:00Z', '2025-05-15T11:00Z'),
      ],
    });

    const result = calculateMetric('changeLeadTime', context);

    expect(result.headline).toBe(2);
    expect(result.records.map((record) => record.key)).toEqual(['!1']);
  });

  it('can count only incidents with a priority, or only certain priorities', () => {
    const incidents = [
      { ...incident('1', '2025-05-12T09:00Z', '2025-05-12T13:00Z'), priority: 'P1' },
      { ...incident('2', '2025-05-13T09:00Z', '2025-05-13T11:00Z'), priority: 'P4' },
      incident('3', '2025-05-14T09:00Z', '2025-05-14T09:30Z'),
    ];
    const resolved = (priorities: string[]) =>
      calculateMetric(
        'recoveryTime',
        metricContext({
          incidents,
          options: {
            ...metricContext().options,
            countedIncidents: 'prioritized',
            priorities,
          },
        }),
      ).headline;

    expect(resolved([])).toBe(3);
    expect(resolved(['p1'])).toBe(4);
  });

  const deployments = [
    deployment(1, '2025-05-06T10:00Z'),
    deployment(2, '2025-05-06T15:00Z'),
    deployment(3, '2025-05-13T10:00Z'),
    deployment(4, '2025-05-14T10:00Z', { status: 'failed' }),
  ];

  it('averages successful deployments per week', () => {
    const result = calculateMetric('deploymentFrequency', metricContext({ deployments }));

    expect(result.headline).toBe(1.5);
    expect(result.secondary[0]?.value).toBe(3);
    expect(result.chart.series[0]?.values).toEqual([2, 1]);
  });

  it('blames an incident on the latest deployment inside the failure window', () => {
    const failed = failedDeployments(
      deployments.slice(0, 3),
      [incident('1', '2025-05-06T16:00Z', null), incident('2', '2025-05-09T10:00Z', null)],
      24,
    );

    expect([...failed.keys()].map((value) => value.id)).toEqual([2]);
  });

  it('reports the change failure rate', () => {
    const result = calculateMetric(
      'changeFailureRate',
      metricContext({ deployments, incidents: [incident('1', '2025-05-06T16:00Z', null)] }),
    );

    expect(result.headline).toBeCloseTo(33.33, 1);
    expect(result.chart.series[0]?.values).toEqual([50, 0]);
  });

  it('measures recovery in clock hours and can ignore low urgency', () => {
    const incidents = [
      incident('1', '2025-05-10T00:00Z', '2025-05-10T02:00Z'),
      incident('2', '2025-05-12T00:00Z', '2025-05-12T10:00Z', 'low'),
    ];

    expect(calculateMetric('recoveryTime', metricContext({ incidents })).headline).toBe(6);
    expect(
      calculateMetric('recoveryTime', metricContext({ incidents, options: { incidentUrgency: 'high' } })).headline,
    ).toBe(2);
  });

  it('counts bugs by creation date', () => {
    const tickets = [
      ticket('B-1', [], { type: 'Bug', createdAt: at('2025-05-13T09:00Z') }),
      ticket('S-1', [], { type: 'User Story' }),
    ];

    const result = calculateMetric('escapedDefects', metricContext({ tickets }));

    expect(result.headline).toBe(1);
    expect(result.chart.series[0]?.values).toEqual([0, 1]);
  });

  it('measures review turnaround in working hours', () => {
    const result = calculateMetric(
      'reviewTurnaround',
      metricContext({
        mergeRequests: [
          // Friday 16:00 to Monday 10:00 is two working hours.
          mergeRequest(1, '2025-05-09T16:00Z', '2025-05-12T10:00Z'),
          mergeRequest(2, '2025-05-13T09:00Z', null),
        ],
      }),
    );

    expect(result.headline).toBeCloseTo(2);
    expect(result.records).toHaveLength(1);
  });
});

describe('rework rate', () => {
  it('counts finished bugs and reopened tickets, each ticket once', () => {
    const reopened = done('R-1', '2025-05-06T09:00Z', '2025-05-06T17:00Z', {
      type: 'Bug',
      transitions: [
        { at: at('2025-05-06T09:00Z'), from: 'To Do', to: 'In Progress' },
        { at: at('2025-05-06T12:00Z'), from: 'In Progress', to: 'Done' },
        { at: at('2025-05-06T13:00Z'), from: 'Done', to: 'In Progress' },
        { at: at('2025-05-06T17:00Z'), from: 'In Progress', to: 'Done' },
      ],
    });
    const tickets = [
      reopened,
      done('B-1', '2025-05-06T09:00Z', '2025-05-07T17:00Z', { type: 'Bug' }),
      done('S-1', '2025-05-06T09:00Z', '2025-05-07T17:00Z'),
      done('S-2', '2025-05-06T09:00Z', '2025-05-08T17:00Z'),
    ];

    const result = calculateMetric('reworkRate', metricContext({ tickets }));

    expect(result.headline).toBe(50);
    expect(result.secondary.map((item) => item.value)).toEqual([2, 1, 4]);
  });
});

describe('merge request size', () => {
  it('reports the usual size and the share of large changes', () => {
    const merged = (iid: number, changedLines: number | null) => ({
      ...mergeRequest(iid, '2025-05-06T09:00Z', '2025-05-06T10:00Z'),
      mergedAt: at('2025-05-07T09:00Z'),
      changedLines,
    });

    const result = calculateMetric(
      'mergeRequestSize',
      metricContext({ mergeRequests: [merged(1, 20), merged(2, 100), merged(3, 900), merged(4, null)] }),
    );

    expect(result.headline).toBe(100);
    expect(result.secondary[1]?.value).toBeCloseTo(33.3, 1);
    expect(result.records).toHaveLength(3);
  });
});

describe('empty data', () => {
  it.each(METRIC_IDS)('%s returns no value instead of failing', (id) => {
    const result = calculateMetric(id, metricContext());

    expect(result.records).toEqual([]);
    expect([null, 0]).toContain(result.headline);
  });
});

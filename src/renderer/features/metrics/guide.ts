import type { MetricId } from '../../../shared/metrics';

export interface Source {
  label: string;
  url: string;
}

/** What a reader needs to use a metric well. Written in plain English on purpose. */
export interface MetricGuide {
  what: string;
  question: string;
  use: string[];
  limits: string[];
  related: MetricId[];
  sources: Source[];
}

const KANBAN: Source = { label: 'The Kanban Guide: flow metrics', url: 'https://kanbanguides.org/the-kanban-guide/' };
const AGEING: Source = {
  label: 'ProKanban: using percentiles to act early',
  url: 'https://prokanban.org/blog/the-kanban-pocket-guide-chapter-2-the-service-level-expectation',
};
const DORA: Source = {
  label: 'DORA: software delivery performance metrics',
  url: 'https://dora.dev/guides/dora-metrics/',
};
const DORA_HISTORY: Source = {
  label: 'DORA: why MTTR became recovery time for failed deployments',
  url: 'https://dora.dev/insights/dora-metrics-history/',
};
const REVIEW: Source = {
  label: 'Google: speed of code reviews',
  url: 'https://google.github.io/eng-practices/review/reviewer/speed.html',
};
const SMALL_CHANGES: Source = {
  label: 'Google: why small changes are better',
  url: 'https://google.github.io/eng-practices/review/developer/small-cls.html',
};
const REVIEW_SIZE: Source = {
  label: 'SmartBear: review fewer than 400 lines at a time',
  url: 'https://smartbear.com/learn/code-review/best-practices-for-peer-code-review/',
};

export const GUIDES: Record<MetricId, MetricGuide> = {
  leadTime: {
    what: 'The working time between raising a ticket and finishing it, including all the time it waited before anyone started.',
    question: 'When someone asks for something, how long until they get it?',
    use: [
      'Use it to set honest expectations with the people who ask for work.',
      'Look at the 85th percentile for promises: 85 of 100 tickets finished at least this fast.',
      'If it is much longer than cycle time, work is waiting in the backlog. Look at what gets started, and when.',
    ],
    limits: [
      'It does not say how hard the work was or whether it was the right work.',
      'An old ticket that is finally done raises it, even if the work itself was quick.',
      'It is not the DORA "change lead time", which runs from a code commit to production.',
    ],
    related: ['cycleTime', 'throughput', 'wip'],
    sources: [KANBAN, DORA],
  },
  cycleTime: {
    what: 'The working time from the moment a ticket is first started until it is done, including any time it was parked.',
    question: 'Once we start something, how long does it take to finish?',
    use: [
      'Use the 85th percentile as a forecast, such as "85 of 100 tickets finish within 9 days".',
      'Talk about the slowest tickets in a retrospective and look for what they waited on.',
      'To make it shorter, work on fewer things at once and split large tickets.',
    ],
    limits: [
      'It does not measure effort: a ticket can sit still for days while the clock runs.',
      'It is only right if ticket statuses are moved when the work really moves.',
      'It should not be used to compare people or teams.',
    ],
    related: ['wip', 'workItemAge', 'throughput'],
    sources: [KANBAN, AGEING],
  },
  throughput: {
    what: 'The number of tickets that reached done in each period.',
    question: 'How much work do we finish?',
    use: [
      'Use the trend over several weeks to forecast how many tickets fit in the next period.',
      'Check for sudden drops, then ask what got in the way.',
      'Read it together with cycle time: finishing more while each ticket takes longer is a warning sign.',
    ],
    limits: [
      'It counts tickets, not their size or value. Splitting tickets makes it go up without more being done.',
      'It does not show whether users are better off.',
      'As a target it is easy to game, so do not set one.',
    ],
    related: ['cycleTime', 'wip', 'escapedDefects'],
    sources: [KANBAN],
  },
  wip: {
    what: 'The average number of tickets that were started and not yet finished, at the end of each working day.',
    question: 'Are we trying to do too many things at once?',
    use: [
      'Agree on a limit with the team, and finish something before starting the next thing.',
      'When it climbs, expect cycle time to climb a little later.',
      'Include review and testing statuses in Settings, or work waiting there is not counted.',
    ],
    limits: [
      'It does not say which tickets are stuck. Use work item age for that.',
      'A low number is not good by itself: the team may be waiting for work.',
      'Work that has no ticket is invisible.',
    ],
    related: ['workItemAge', 'cycleTime', 'throughput'],
    sources: [KANBAN],
  },
  workItemAge: {
    what: 'For each unfinished ticket, the working time since it was started.',
    question: 'Which tickets need help today?',
    use: [
      'Look at it in the daily stand-up and start with the oldest ticket.',
      'When a ticket gets older than the usual cycle time, pair on it, split it or remove the blocker.',
      'The dashed line is the time 85 of 100 tickets finished within over the last 90 days. Yellow tickets are past it.',
    ],
    limits: [
      'It shows today only. The date range does not change it.',
      'It does not say why a ticket is old.',
      'A ticket left in progress by mistake looks like a real problem.',
    ],
    related: ['cycleTime', 'wip'],
    sources: [KANBAN, AGEING],
  },
  timeInStatus: {
    what: 'For finished tickets, the average working time spent in each status after work first started.',
    question: 'Where does our work wait?',
    use: [
      'Look at the longest bar first. Waiting for review or for a stakeholder is often longer than the work itself.',
      'Agree on one change for that step, such as a time of day for reviews, and check again in a few weeks.',
      'Click a bar to see which tickets waited longest there.',
    ],
    limits: [
      'It is only as good as the way statuses are moved on the board.',
      'A status does not say whether someone was working or the ticket was waiting.',
      'It does not include time before work started. Lead time covers that.',
    ],
    related: ['cycleTime', 'wip', 'reviewTurnaround'],
    sources: [KANBAN],
  },
  changeLeadTime: {
    what: 'The working time from the first commit of a change until that change is running in production.',
    question: 'How quickly does finished code reach users?',
    use: [
      'A shorter time means problems are found sooner and fixes go out faster.',
      'If it is long, check where it waits: review, testing or the deployment itself.',
      'Smaller merge requests usually bring it down.',
    ],
    limits: [
      'It does not include the time spent before the first commit.',
      'It assumes the next production deployment after a merge carries that change.',
      'DORA counts clock time. Streamline counts working time, like its other durations.',
    ],
    related: ['deploymentFrequency', 'reviewTurnaround', 'changeFailureRate'],
    sources: [DORA],
  },
  deploymentFrequency: {
    what: 'The number of successful deployments to production, per week, across the projects of the team.',
    question: 'How often do we get changes to users?',
    use: [
      'Aim for small and frequent releases: each one is easier to check and to undo.',
      'When it drops, look for large changes, slow tests or manual approval steps.',
      'Always read it next to change failure rate, so that speed is not bought with breakage.',
    ],
    limits: [
      'It does not say how big or useful each release was.',
      'All projects are added together, so one busy service can hide a quiet one.',
      'Deployments that are not recorded in GitLab environments are not seen.',
    ],
    related: ['changeFailureRate', 'recoveryTime', 'reviewTurnaround'],
    sources: [DORA],
  },
  changeFailureRate: {
    what: 'The share of production deployments that were followed by an incident within the failure window.',
    question: 'How often does a release cause trouble?',
    use: [
      'Follow the trend rather than a single month.',
      'For a high value, open the details and check which incidents were really caused by a release.',
      'Improve it with smaller changes, better tests and gradual rollouts.',
    ],
    limits: [
      'It is a guess based on time. An incident after a release is not always caused by it.',
      'If monitoring opens an incident for every short alert, the value will be far too high.',
      'DORA counts releases that needed a rollback or a hotfix. Streamline cannot see that directly.',
    ],
    related: ['recoveryTime', 'deploymentFrequency', 'escapedDefects'],
    sources: [DORA],
  },
  recoveryTime: {
    what: 'The clock time, including nights and weekends, from an incident being triggered to being resolved.',
    question: 'When something breaks, how fast is it fixed?',
    use: [
      'Look at the median, and read the longest incidents one by one.',
      'Shorten it with good alerts, clear ownership, easy rollbacks and feature switches.',
      'Check that "resolved" in PagerDuty means users are no longer affected.',
    ],
    limits: [
      'Alerts that close themselves pull the number down and say nothing about real outages.',
      'It does not show how many users were affected or how badly.',
      'DORA now only counts failures caused by a deployment. This counts every incident.',
    ],
    related: ['changeFailureRate', 'deploymentFrequency'],
    sources: [DORA, DORA_HISTORY],
  },
  escapedDefects: {
    what: 'The number of bug tickets created in each period.',
    question: 'Are problems getting through to people?',
    use: [
      'Watch for a rise after large releases or busy periods.',
      'Group the bugs by cause and fix the most common cause first.',
      'Agree on a way to mark bugs found in production, to make this number sharper.',
    ],
    limits: [
      'It includes bugs caught before release, so the real number that escaped is lower.',
      'It does not weigh a small typo differently from a broken checkout.',
      'More bug reports can mean better reporting, not worse quality.',
    ],
    related: ['changeFailureRate', 'throughput'],
    sources: [DORA],
  },
  reviewTurnaround: {
    what: 'The working time from a merge request being ready until someone other than its author comments or approves.',
    question: 'How long does code wait before a second person looks at it?',
    use: [
      'A common rule is to answer within one working day.',
      'Keep merge requests small: they get reviewed sooner and better.',
      'Agree on set times of day for reviews rather than interrupting focused work.',
    ],
    limits: [
      'It does not measure how careful the review was. A very short time can mean approval without reading.',
      'It stops at the first response, not at the merge.',
      'Automated reviewers must be listed as ignored in Settings, or they count as people.',
    ],
    related: ['mergeRequestSize', 'cycleTime', 'deploymentFrequency'],
    sources: [REVIEW],
  },
  mergeRequestSize: {
    what: 'The lines added and removed by each merged merge request. Generated files and lock files are left out.',
    question: 'Can a person still review our changes properly?',
    use: [
      'Aim for changes a reviewer can read in one sitting. Under about 400 lines is a good habit.',
      'When it grows, expect slower reviews and more missed mistakes. Split the work into smaller steps.',
      'Watch it closely when code is written with AI tools, which make large changes easy to produce.',
    ],
    limits: [
      'Lines are not difficulty: ten lines can be riskier than a thousand.',
      'Very large changes are counted only as far as GitLab shows them.',
      'It says nothing about how carefully the change was reviewed.',
    ],
    related: ['reviewTurnaround', 'changeLeadTime', 'changeFailureRate'],
    sources: [SMALL_CHANGES, REVIEW_SIZE],
  },
  reworkRate: {
    what: 'The share of finished tickets that fixed a bug, or that were reopened after they were done.',
    question: 'How much of our work goes into fixing and redoing?',
    use: [
      'Read it next to the speed metrics: finishing more is no gain if more of it is fixing.',
      'When it rises, open the tickets behind it and ask what would have prevented them.',
      'Use Check tickets to see which tickets were reopened.',
    ],
    limits: [
      'A bug is not always the team’s mistake: it may be old, or come from somewhere else.',
      'A fix raised as a task or story is not seen.',
      'It is not DORA’s deployment rework rate, which counts unplanned releases.',
    ],
    related: ['escapedDefects', 'changeFailureRate', 'throughput'],
    sources: [DORA],
  },
};

import type {
  Deployment,
  Incident,
  MergeRequest,
  Sprint,
  SprintAddition,
  StatusChange,
  Ticket,
} from '../../domain/entities';
import type {
  DeliveryRepository,
  SyncStateRepository,
  TeamRepository,
  WorkItemRepository,
} from '../../domain/repositories';
import { defaultTeamConfig } from '../../shared/team-defaults';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const SPRINT_COUNT = 30;

const SPRINT_NAMES = [
  'Aurora', 'Basalt', 'Comet', 'Delta', 'Ember', 'Fjord', 'Glacier', 'Harbor', 'Iris', 'Juniper',
  'Kestrel', 'Lantern', 'Meteor', 'Nimbus', 'Orchid', 'Prism', 'Quartz', 'Rapids', 'Solstice', 'Tundra',
  'Umbra', 'Vortex', 'Willow', 'Xenon', 'Yarrow', 'Zephyr', 'Atlas', 'Borealis', 'Cascade', 'Drift',
];
const VERBS = ['Add', 'Improve', 'Fix', 'Refactor', 'Speed up', 'Simplify', 'Migrate', 'Harden', 'Automate'];
const OBJECTS = [
  'checkout flow', 'search ranking', 'billing export', 'login screen', 'webhook retries', 'audit log',
  'product feed', 'cache warming', 'notification emails', 'admin filters', 'API pagination', 'image uploads',
];
const PEOPLE = ['ada', 'grace', 'linus', 'margaret', 'dennis'];

/** Deterministic pseudo-random numbers (mulberry32), so demo data looks the same every time. */
function randomSource(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
  return {
    next,
    between: (low: number, high: number) => low + next() * (high - low),
    integer: (low: number, high: number) => Math.floor(low + next() * (high - low + 1)),
    pick: <T>(values: readonly T[]) => values[Math.floor(next() * values.length)] as T,
  };
}

type Random = ReturnType<typeof randomSource>;

/** Moves weekends to Monday and keeps the time inside office hours. */
function officeTime(ms: number, random: Random): number {
  const date = new Date(ms);
  const weekday = date.getUTCDay();
  if (weekday === 0 || weekday === 6) {
    date.setUTCDate(date.getUTCDate() + (weekday === 6 ? 2 : 1));
  }
  date.setUTCHours(random.integer(7, 15), random.integer(0, 59), 0, 0);
  return date.getTime();
}

function mondayBefore(ms: number): number {
  const date = new Date(ms);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  date.setUTCHours(8, 0, 0, 0);
  return date.getTime();
}

export interface DemoRepositories {
  teams: TeamRepository;
  workItems: WorkItemRepository;
  delivery: DeliveryRepository;
  syncState: SyncStateRepository;
}

export function seedDemoData(repositories: DemoRepositories, now: number): void {
  [
    { name: 'Rocket', project: 'SHOP', seed: 7, size: 13 },
    { name: 'Atlas', project: 'ATL', seed: 23, size: 9 },
  ].forEach((team) => seedTeam(repositories, now, team));
}

function seedTeam(
  { teams, workItems, delivery, syncState }: DemoRepositories,
  now: number,
  profile: { name: string; project: string; seed: number; size: number },
): void {
  const random = randomSource(profile.seed);
  const config = defaultTeamConfig(profile.name);
  config.jira.projectKey = profile.project;
  config.jira.boardId = 100 + profile.seed;
  config.jira.inProgressStatuses = ['In Progress', 'In Review'];
  config.gitlab.projects = [`${profile.name.toLowerCase()}/api`, `${profile.name.toLowerCase()}/web`];
  config.pagerDuty.serviceIds = ['PDEMO01'];
  const team = teams.insert(config);

  const firstMonday = mondayBefore(now - 4 * DAY) - (SPRINT_COUNT - 1) * 14 * DAY;
  const sprints: Sprint[] = [];
  const tickets: Ticket[] = [];
  const members = new Map<number, string[]>();
  const mergeRequests: MergeRequest[] = [];
  let ticketNumber = 100;

  for (let index = 0; index < SPRINT_COUNT; index += 1) {
    const id = profile.seed * 1000 + index;
    const startedAt = firstMonday + index * 14 * DAY;
    const endsAt = startedAt + 11 * DAY + 9 * HOUR;
    const isActive = index === SPRINT_COUNT - 1;
    // Later sprints go a little better, so the trends have something to show.
    const maturity = index / (SPRINT_COUNT - 1);
    const sprint: Sprint = {
      id,
      name: `Sprint ${SPRINT_NAMES[index % SPRINT_NAMES.length]}`,
      goal: `${random.pick(VERBS)} the ${random.pick(OBJECTS)} and ${random.pick(VERBS).toLowerCase()} the ${random.pick(OBJECTS)}.`,
      state: isActive ? 'active' : 'closed',
      startedAt,
      endsAt,
      completedAt: isActive ? null : endsAt,
    };
    sprints.push(sprint);
    members.set(id, []);

    const count = profile.size + random.integer(-2, 4);
    for (let position = 0; position < count; position += 1) {
      const key = `${profile.project}-${(ticketNumber += 1)}`;
      const addedLate = random.next() < 0.14;
      const addedAt = addedLate ? officeTime(startedAt + random.between(1, 6) * DAY, random) : startedAt - DAY;
      const createdAt = Math.min(officeTime(addedAt - random.between(1, 28) * DAY, random), addedAt);
      const begins = Math.max(addedAt, startedAt) + random.between(0, 7) * DAY;
      const startedWork = officeTime(begins, random);
      const effort = random.between(0.4, 1) * random.between(1, 8) * (1.35 - maturity * 0.5);
      const review = startedWork + effort * DAY * 0.7;
      const finished = officeTime(startedWork + effort * DAY, random);

      const transitions: StatusChange[] = [];
      let status = 'To Do';
      const move = (at: number, to: string) => {
        if (at <= now) {
          transitions.push({ at, from: status, to });
          status = to;
        }
      };
      // A few tickets show habits that the ticket check is there to find.
      const isInstant = ticketNumber % 29 === 0;
      move(startedWork, 'In Progress');
      if (ticketNumber % 23 === 0) {
        move(startedWork + effort * DAY * 0.2, 'To Do');
        move(startedWork + effort * DAY * 0.4, 'In Progress');
      }
      if (!isInstant && review > startedWork && review < finished) {
        move(review, 'In Review');
      }
      // A few items stall, which is what the work item age chart is for.
      if (!(random.next() < 0.12 && index >= SPRINT_COUNT - 3)) {
        const doneAt = isInstant ? startedWork + 60_000 : Math.max(finished, startedWork + HOUR);
        move(doneAt, 'Done');
        if (ticketNumber % 41 === 0) {
          move(doneAt + DAY, 'In Progress');
          move(doneAt + DAY + 3 * HOUR, 'Done');
        }
      }

      const sprintAdditions: SprintAddition[] = [{ sprintId: id, at: addedAt }];
      const roll = random.next();
      const type =
        roll < 0.44 ? 'User Story' : roll < 0.68 ? 'Task' : roll < 0.87 - maturity * 0.06 ? 'Bug' : 'Technical Story';
      const ticket: Ticket = {
        key,
        summary: `${random.pick(VERBS)} ${random.pick(OBJECTS)}`,
        type,
        status,
        storyPoints: random.pick([1, 2, 3, 3, 5, 5, 8]),
        createdAt: Math.min(createdAt, now),
        updatedAt: transitions.at(-1)?.at ?? Math.min(createdAt, now),
        transitions,
        sprintAdditions,
      };
      if (ticket.createdAt <= now && addedAt <= now) {
        tickets.push(ticket);
        members.get(id)?.push(key);
      }

      if (startedWork <= now && random.next() < 0.85) {
        const readyAt = Math.min(officeTime(startedWork + effort * DAY * 0.6, random), now);
        const wait = random.between(0.2, 1) * random.between(1, 22) * (1.4 - maturity * 0.7) * HOUR;
        const firstReviewAt = readyAt + wait <= now ? officeTime(readyAt + wait, random) : null;
        const project = random.pick(config.gitlab.projects);
        mergeRequests.push({
          projectId: project,
          iid: ticketNumber,
          title: `${key}: ${ticket.summary}`,
          author: random.pick(PEOPLE),
          state: firstReviewAt ? 'merged' : 'opened',
          draft: false,
          createdAt: readyAt,
          updatedAt: firstReviewAt ?? readyAt,
          readyAt,
          firstReviewAt: firstReviewAt !== null && firstReviewAt >= readyAt ? firstReviewAt : readyAt + HOUR,
          mergedAt: firstReviewAt,
          firstCommitAt: ticketNumber % 17 === 0 ? startedWork - 2 * DAY : readyAt - effort * DAY * 0.4,
          // Changes get smaller over time, like the other made-up trends.
          changedLines: Math.round(5 + random.between(0.1, 1) ** 2 * 700 * (1.9 - maturity * 1.5)),
          url: null,
        });
      }
    }
  }

  const { deployments, incidents } = seedOperations(random, firstMonday, now, config.gitlab.projects);

  workItems.upsertSprints(team.id, sprints);
  workItems.upsertTickets(team.id, tickets);
  members.forEach((keys, sprintId) => workItems.replaceSprintMembers(team.id, sprintId, keys));
  delivery.upsertDeployments(team.id, deployments);
  delivery.upsertMergeRequests(team.id, mergeRequests);
  delivery.upsertIncidents(team.id, incidents);

  // Says how far back the made-up history goes, so that it is not compared with time before it.
  const resources = ['jira:tickets', 'pagerduty:incidents'].concat(
    config.gitlab.projects.flatMap((project) => [`gitlab:deployments:${project}`, `gitlab:merge_requests:${project}`]),
  );
  for (const resource of resources) {
    syncState.save(team.id, resource, { syncedUntil: now, historyFrom: firstMonday });
  }
}

function seedOperations(random: Random, from: number, now: number, projects: string[]) {
  const deployments: Deployment[] = [];
  const incidents: Incident[] = [];

  for (let day = from; day < now; day += DAY) {
    const weekday = new Date(day).getUTCDay();
    if (weekday === 0 || weekday === 6) {
      continue;
    }
    const maturity = (day - from) / (now - from);
    const count = Math.floor(random.between(0, 1.2 + maturity * 1.6));
    for (let position = 0; position < count; position += 1) {
      const finishedAt = officeTime(day, random);
      if (finishedAt > now) {
        continue;
      }
      deployments.push({
        projectId: random.pick(projects),
        id: deployments.length + 1,
        environment: 'production',
        status: 'success',
        ref: 'main',
        finishedAt,
        url: null,
      });

      if (random.next() < 0.17 - maturity * 0.11) {
        const createdAt = finishedAt + random.between(0.2, 8) * HOUR;
        const resolvedAt = createdAt + random.between(0.3, 1) * random.between(1, 9) * (1.5 - maturity) * HOUR;
        if (createdAt <= now) {
          const number = incidents.length + 1;
          incidents.push({
            id: `PDEMO${number}`,
            number,
            title: `Errors after deploying the ${random.pick(OBJECTS)}`,
            serviceId: 'PDEMO01',
            urgency: random.next() < 0.7 ? 'high' : 'low',
            priority: number % 3 === 0 ? null : 'P2',
            status: resolvedAt <= now ? 'resolved' : 'triggered',
            createdAt,
            resolvedAt: resolvedAt <= now ? resolvedAt : null,
            url: null,
          });
        }
      }
    }
  }

  return { deployments, incidents };
}

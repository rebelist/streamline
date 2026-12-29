<h1 align="center"><img src="docs/images/streamline.png" alt="Streamline" width="400"/></h1>
<p align="center">
    <b>Engineering metrics for teams, as a Mac app</b>
</p>

<p align="center">
   <a href="https://github.com/rebelist/streamline/releases"><img src="https://img.shields.io/badge/Release-2.0.0-e63946?logo=github&logoColor=white" alt="Release 2.0.0" /></a>
   <a href="https://github.com/rebelist/streamline/actions/workflows/ci.yaml"><img src="https://github.com/rebelist/streamline/actions/workflows/ci.yaml/badge.svg" alt="CI" /></a>
   <a href="https://codecov.io/gh/rebelist/streamline"><img src="https://codecov.io/gh/rebelist/streamline/graph/badge.svg?token=V4S567489L" alt="Coverage" /></a>
   <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" /></a>
   <a href="https://www.anthropic.com/claude"><img src="https://img.shields.io/badge/Built%20with-Claude-D97757?logo=claude&logoColor=white" alt="Built with Claude" /></a>
</p>

Streamline reads from **Jira**, **GitLab** and **PagerDuty** and shows how work flows through a team: how long things
take, where they wait, how often you release and how quickly you recover. The data stays on your Mac, and there is no
server to run.

![The Streamline dashboard, filled with made-up data](docs/images/dashboard.png)

## Why I built it

I'm an engineering manager. Story points and sprint goals say little about whether work is flowing, releases are safe or
problems get fixed quickly. I wanted one place to see that, and to use it for better conversations with a team, not to
score people.

That shaped a few choices:

- **Measure the system, not the people.** There are no leaderboards, and no chart is broken down by person.
- **Be open about limits.** Every metric says what it does *not* tell you, and estimates are called estimates.
- **Talk before correcting.** Tickets with unusual histories are listed for the team to discuss, not quietly adjusted.
- **Watch what AI changes, not who used it.** Change size, review time and rework show whether a team is coping with
  faster code.

## What it shows

| Area | Metrics |
|---|---|
| Flow | Lead Time, Cycle Time, Throughput, Work in Progress, Work Item Age, Time in Status |
| Engineering | Change Lead Time, Deployment Frequency, Change Failure Rate, Recovery Time, Escaped Defects, Rework Rate, Code Review Turnaround, Merge Request Size |

You choose and arrange the charts, pick any date range, and click through to the tickets behind a number. There is also
a view of each sprint, and support for several teams.

## Try it

1. Download the `.dmg` for your Mac from [Releases](https://github.com/rebelist/streamline/releases).
2. Open the app and choose **Explore with demo data**. No accounts are needed.

The app is not notarised by Apple, so macOS asks you to confirm the first time.
[Getting started](docs/manual/01-getting-started.md) shows how.

## Documentation

- **[User manual](docs/manual/README.md)**: setup, the dashboard and sprints, with screenshots
- **[How the numbers are calculated](docs/manual/05-how-metrics-are-calculated.md)**: rules, examples and limitations
- **[Working with tickets](docs/manual/06-working-with-tickets.md)**: team habits that make the numbers true, and why

## How it was built

Version 2 is a rewrite of my earlier Python web app, built with [Claude](https://www.anthropic.com/claude). I decided
what it should do and how it should look, and checked the results against real data. Claude wrote the code, the tests
and the manual.

It uses Electron, TypeScript, React and SQLite. The calculations are kept apart from the rest and tested on their own,
with integration and end-to-end tests around them. Tokens are encrypted using the macOS Keychain, and the app only reads
from your services.

To run it from source you need macOS and Node.js 26:

```bash
npm install && npx install-electron
npm run dev      # start the app
npm run check    # type check, lint and tests
```

[CLAUDE.md](CLAUDE.md) describes the architecture and the rules the code follows.

## License

[MIT](LICENSE)

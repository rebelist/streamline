<p align="center"><img src="images/banner.svg" alt="Streamline user manual" width="100%"></p>

Streamline is a Mac app that shows how work moves through your team: how long things take, how much gets finished, how
often you release and how quickly you recover when something breaks. It reads from **Jira**, **GitLab** and
**PagerDuty**, keeps a copy on your Mac and draws the charts. It never changes anything in those services.

![The dashboard with example data](images/dashboard.png)

> [!NOTE]
> Every picture in this manual shows made-up example data.

## Chapters

| | Chapter | Read it to learn |
|---|---|---|
| 1 | [Getting started](01-getting-started.md) | How to install the app and look around in five minutes |
| 2 | [Settings and sync](02-settings.md) | How to connect your services and describe your team |
| 3 | [The dashboard](03-dashboard.md) | How to choose metrics, change dates and see what is behind a number |
| 4 | [Sprints](04-sprints.md) | What each sprint figure means |
| 5 | [How the numbers are calculated](05-how-metrics-are-calculated.md) | The exact rules, with examples and limitations |
| 6 | [Working with tickets](06-working-with-tickets.md) | Good habits that make the numbers true, and why |
| 7 | [Problems and privacy](07-troubleshooting.md) | What to do when something looks wrong, and where your data lives |

## Where to start

| If you are | Start with |
|---|---|
| New to Streamline | [Getting started](01-getting-started.md) |
| Setting it up for a team | [Settings and sync](02-settings.md) |
| Someone who moves tickets every day | [Working with tickets](06-working-with-tickets.md) |
| Reading the numbers to make decisions | [How the numbers are calculated](05-how-metrics-are-calculated.md) |

## Three things to remember

1. **The numbers describe the board.** If a ticket is moved late, the number is late too.
2. **Look at the trend, not one value.** One slow week means little. Three slow months mean something.
3. **Measure the system, not the people.** These numbers are for improving how a team works. Using them to rank people
   makes people change the numbers instead of the work.

## Words used in this manual

| Word | Meaning |
|---|---|
| Ticket | A Jira issue, such as a story, task or bug |
| Status | The column a ticket is in, such as *In Progress* or *Done* |
| Merge request | A proposed code change in GitLab |
| Deployment | A release of code to an environment, such as production |
| Incident | A problem raised in PagerDuty |
| Working day | A day of work time. Nights, weekends and public holidays do not count |
| Median | The middle value: half are faster, half are slower |
| 85th percentile | 85 out of 100 were at least this fast |
| Sync | Copying what changed from your services to your Mac |

---

Next: [Getting started](01-getting-started.md)

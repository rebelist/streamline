[Manual home](README.md) · Previous: [Settings and sync](02-settings.md) · Next: [Sprints](04-sprints.md)

# The dashboard

![The dashboard with numbered parts](images/dashboard.png)

| Number | What it is |
|:---:|---|
| **1** | Team switcher |
| **2** | Date range: two weeks to a year, or **Custom** for any two dates |
| **3** | Group by day, week, month or sprint. **Automatic** picks what reads best |
| **4** | [Ticket type](#filter-by-ticket-type): all types, or only one |
| **5** | [Check tickets](#check-tickets): tickets that may be distorting the numbers |
| **6** | [Choose metrics](#choose-metrics) |
| **7** | One card per metric, with the number for the selected dates |
| **8** | One chart per metric |

The dot at the top right tells you about the data: **green** is up to date, **yellow** needs a look, **red** means the
last action failed.

## Filter by ticket type

Pick a type, such as **Bug** or **User Story**, to see only those tickets. The list is the team’s **Issue types** from
Settings. To offer another type there, add it in Settings and sync again.

| Narrowed by the filter | Not narrowed |
|---|---|
| Lead Time, Cycle Time, Throughput, Work in Progress, Work Item Age, Time in Status, Rework Rate, Check tickets | Escaped Defects (always bugs), everything from GitLab and PagerDuty, and Sprints |

Charts that are not narrowed say so. With **Bug** chosen, Rework Rate is always 100%, because every bug counts as rework.

Sub-tasks are a type of their own in Jira. They are only counted if you add them to **Issue types**, and then each one
counts as a ticket next to its parent, which raises Throughput. It is usually better to leave them out.

## Read a card

A card shows the number for your dates and how it compares with the period just before, of the same length. Click a
card to list what is behind its number.

| You see | Meaning |
|---|---|
| Green arrow | Better than before |
| Red arrow | Worse than before |
| Grey arrow | Changed, but neither is better |
| No earlier data | The period before is older than what was downloaded |

The arrow shows which way the number went; the colour says whether that is good. A *falling* cycle time is green.

## Read a chart

<img src="images/widget-cycle-time.png" alt="The Cycle Time chart" width="760">

| Part | What it does |
|---|---|
| Sentence under the title | What the number means |
| ⓘ | How it is calculated |
| **Expand** | Opens the metric's own page |
| **Details** | Lists everything behind the number |
| ✕ | Removes the chart from the dashboard |
| Click a point or bar | Lists what is behind that period only |

Green charts are about **flow**, orange about **engineering**.

Drag the dots next to a title to move a chart. Drag its lower right corner to resize it. Your layout is saved for each
team.

## See what is behind a number

**Details** lists the tickets, merge requests, releases or incidents. Click a line to open it in Jira, GitLab or
PagerDuty.

![The list behind Cycle Time](images/details.png)

## Look at one metric closely

**Expand** shows the chart full size, with what it means, how to use it and what it does *not* tell you. Changing the
dates here does not change your dashboard.

![The page for Cycle Time](images/metric-page.png)

## Choose metrics

Tick what you want to follow. Each team keeps its own choice.

![The list of metrics](images/choose-metrics.png)

A few good starting sets:

| Question | Metrics |
|---|---|
| Are we getting things finished? | Cycle Time, Throughput, Work in Progress |
| What needs help today? | Work Item Age |
| Where does work wait? | Time in Status, Code Review Turnaround |
| Can reviews keep up, for example with AI-written code? | Merge Request Size, Code Review Turnaround, Rework Rate |
| Are we releasing safely? | Deployment Frequency, Change Failure Rate, Recovery Time, Change Lead Time |

## Two charts worth knowing

**Work Item Age** shows what is open now. The dashed line is the time within which 85 of 100 recent tickets were
finished. Yellow tickets are past it: talk about them first.

<img src="images/widget-work-item-age.png" alt="Work Item Age with two tickets past the line" width="420">

**Time in Status** shows where finished tickets spent their time. The longest bar is the first place to look.

<img src="images/widget-time-in-status.png" alt="Time in Status by status" width="600">

## Check tickets

Press **Check tickets** to see tickets from the selected dates whose history looks unusual.

![Tickets to check](images/check-tickets.png)

| Group | What it probably means | What to do |
|---|---|---|
| Finished within minutes | The ticket was dragged across the board after the work | Move tickets as you go |
| Code before the ticket was started | Work began before the ticket was moved | Move the ticket before the first commit |
| Sent back to waiting | Something stopped the work | Ask what, and whether it can be prevented |
| Reopened after Done | Something was missed | Check what "done" should include |

Nothing is corrected or hidden. The list is for a conversation, not for blame.

---

[Manual home](README.md) · Previous: [Settings and sync](02-settings.md) · Next: [Sprints](04-sprints.md)

[Manual home](README.md) · Previous: [Sprints](04-sprints.md) · Next: [Working with tickets](06-working-with-tickets.md)

# How the numbers are calculated

**On this page:** [Working time](#working-time) · [Start and done](#when-a-ticket-starts-and-when-it-is-done) ·
[Median and 85th percentile](#median-and-85th-percentile) · [Flow](#flow-metrics) ·
[Engineering](#engineering-metrics) · [Limits](#what-no-number-here-can-tell-you)

![The three time measures on one timeline](images/time-measures.svg)

## Working time

Durations count only time when the team works. With the standard settings that is Monday to Friday, 08:00 to 18:00, at
most 8 hours a day, without public holidays. **8 working hours are one working day.**

| From | To | Counts as |
|---|---|---|
| Monday 16:00 | Tuesday 10:00 | 4 hours = **0.5 days** |
| Friday 16:00 | Monday 10:00 | 4 hours = **0.5 days**; the weekend is free |
| Monday 08:00 | Wednesday 18:00 | **3 days** |
| Saturday 10:00 | Sunday 18:00 | **0 days** |

**Recovery Time** is the one exception. It counts clock time, because incidents do not wait for office hours.

> [!NOTE]
> A day can never count more than 8 hours, although the window is 10 hours long. So the parts of a day can add up to
> slightly more than the whole, for example in Time in Status. Work done at night or on weekends counts as zero.

## When a ticket starts, and when it is done

| Moment | Rule |
|---|---|
| **Started** | The **first** time it moved into an in-progress status |
| **Done** | It is in a done status **now**. The date is its latest move into done |
| **Reopened** | It stops counting until it is done again, then counts at the new date |
| **Sent back** | The clock keeps running. Waiting is still waiting for whoever asked |

### Example: started, sent back, started again

| Days | Status |
|---|---|
| Week 1, Monday and Tuesday | In Progress |
| Week 1, Wednesday to Friday | back to Ready |
| Week 2, Monday and Tuesday, then Done | In Progress |

- **Cycle Time: 7 working days**, from the first start to Done.
- **Time in Status:** In Progress 4 days, Ready 3 days.

## Median and 85th percentile

Say five tickets took **1, 2, 2, 3 and 10** days.

| Figure | Value | In words |
|---|---|---|
| Median | 2 days | A typical ticket |
| 85th percentile | 5.8 days | 85 of 100 tickets are at least this fast |
| Average (not used) | 3.6 days | Pulled up by the one slow ticket |

Use the median to see what is normal, and the 85th percentile to promise a date. The percentile is worked out between
the two nearest values.

## Comparing periods

Each number is compared with the period of the same length just before. The change is relative: a failure rate that goes
from 10% to 5% shows as 50% down. No comparison is shown if the earlier period is older than the downloaded history.

When grouped **by sprint**, a finished ticket belongs to the sprints it is part of, if it was done before the sprint
closed. The big number still uses the dates you selected, so the bars need not add up to it.

---

## Flow metrics

Source: Jira. Only the issue types chosen for the team are counted.

### Lead Time

| Question | When someone asks for something, how long until they get it? |
|---|---|
| Calculation | Working days from **created** to **done**, for tickets finished in the period |
| Lower is | better |
| Limits | An old ticket that is finally done raises it, however quick the work was |

### Cycle Time

| Question | Once we start something, how long does it take to finish? |
|---|---|
| Calculation | Working days from **first start** to **done**, for tickets finished in the period |
| Lower is | better |
| Limits | Not a measure of effort. Tickets that were never in progress are left out. A start recorded late makes it look short |

### Throughput

| Question | How much do we finish? |
|---|---|
| Calculation | Number of tickets done in each period |
| Higher is | better |
| Limits | Counts tickets, not size or value. Splitting tickets raises it |

### Work in Progress

| Question | Are we doing too many things at once? |
|---|---|
| Calculation | Tickets in an in-progress status at the end of each working day, averaged over the period |
| Lower is | better |
| Limits | A ticket started and finished on the same day does not show. Work without a ticket is invisible |

### Work Item Age

| Question | Which open tickets need help today? |
|---|---|
| Calculation | Working days since first start, for tickets in progress **now**. The date range does not apply |
| Line on the chart | 85th percentile of the cycle time of tickets finished in the last 90 days |
| Limits | A ticket sent back to waiting is hidden until it restarts; then its full age returns |

### Time in Status

| Question | Where does our work wait? |
|---|---|
| Calculation | Average working days per finished ticket in each status, from first start to done. Up to 12 statuses |
| Limits | A status does not show whether someone was working or the ticket was waiting |

---

## Engineering metrics

### Change Lead Time

| Source | GitLab |
|---|---|
| Question | How quickly does written code reach users? |
| Calculation | Working days from the **first commit** of a merge request to the first successful production release of that project after the merge. Median and 85th percentile |
| Lower is | better |
| Limits | It assumes that release carried the change. Every merged request counts, also one merged into another branch. Merges older than the first downloaded release are left out |

### Deployment Frequency

| Source | GitLab |
|---|---|
| Question | How often do users get changes? |
| Calculation | Successful releases to the production environment, per week on average |
| Higher is | better |
| Limits | A rollback or repeat release counts too. Releases not recorded in GitLab environments are missing |

### Change Failure Rate

| Source | GitLab and PagerDuty |
|---|---|
| Question | How often does a release cause trouble? |
| Calculation | Share of releases followed by an incident. Each incident counts against the latest release finished before it, within the failure window (24 hours) |
| Lower is | better |
| Limits | **An estimate.** Neither tool records which release caused what, so it is matched by time only |

### Recovery Time (MTTR)

| Source | PagerDuty |
|---|---|
| Question | When something breaks, how long until it works again? |
| Calculation | Clock hours from triggered to resolved. Median, with the average next to it |
| Lower is | better |
| Limits | Only as true as the moment someone presses *Resolve*. Open incidents are not in the median |

### Escaped Defects

| Source | Jira |
|---|---|
| Question | How many bugs are being raised? |
| Calculation | Bug tickets **created** in the period |
| Lower is | better |
| Limits | Includes bugs caught before release, so read it as an upper limit. Better bug reporting raises it |

### Rework Rate

| Source | Jira |
|---|---|
| Question | How much of our work goes into fixing and redoing? |
| Calculation | Share of finished tickets that are bugs, or that left a done status at some point. Each ticket counts once |
| Lower is | better |
| Limits | A bug is not always the team's mistake. A fix raised as a task or story is not seen |

### Code Review Turnaround

| Source | GitLab |
|---|---|
| Question | How long does a change wait for a first look? |
| Calculation | Working hours from *ready for review* to the first comment or approval by someone else. Drafts and bots are ignored |
| Lower is | better |
| Limits | Says nothing about how careful the review was. Requests never reviewed do not appear |

### Merge Request Size

| Source | GitLab |
|---|---|
| Question | Can a person still review our changes properly? |
| Calculation | Lines added plus lines removed by each merged request. Median and 85th percentile, and the share over 400 lines |
| Left out | Files GitLab marks as generated, lock files, minified files and test snapshots |
| Lower is | better |
| Limits | Lines are not difficulty. For very large files GitLab does not send the content, so huge changes are counted low |

### What about AI tools?

Streamline does not count who used AI. It shows what changes when a team does: whether changes grow (Merge Request
Size), whether reviews keep up (Code Review Turnaround), and whether more work comes back (Rework Rate and Change
Failure Rate).

---

## What no number here can tell you

- Whether the work was the right work, or helped anyone.
- How hard a ticket was.
- How good the code is.
- How people feel: whether they are tired, stuck or proud.
- Who did well. Do not use these numbers to judge a person.

These also limit the data itself:

| Limit | Effect |
|---|---|
| Jira's *resolution* is not read | A ticket closed as "Won't do" in a done status counts as finished |
| Status names are matched as written | A renamed status is missed unless both names are listed |
| Only downloaded history is used | Very old tickets and periods are not included |
| Changes in Jira apply to the past | A reopened or re-estimated ticket changes older figures |
| Closed sprints are downloaded once | Later changes to their ticket list are not picked up |

---

[Manual home](README.md) · Previous: [Sprints](04-sprints.md) · Next: [Working with tickets](06-working-with-tickets.md)

[Manual home](README.md) · Previous: [How the numbers are calculated](05-how-metrics-are-calculated.md) · Next: [Problems and privacy](07-troubleshooting.md)

# Working with tickets

Streamline cannot see people working. It only sees **when tickets move**. These habits keep the board true, which makes
the numbers useful, and also makes daily work easier for the team.

## The one rule

> **Move the ticket when the work moves, not later.**

```mermaid
flowchart LR
    R[Ready] -- "you start" --> P[In Progress]
    P -- "you ask for review" --> V[Code Review]
    V -- "review passed" --> T[Testing]
    T -- "really finished" --> D[Done]
    V -. "changes needed" .-> P
    T -. "defect found" .-> P
```

Every status between *Ready* and *Done* in this picture should be listed under **In-progress statuses** in Settings.

## Daily habits

| Do | Why |
|---|---|
| Move a ticket to *In Progress* **before** your first commit | Cycle Time starts here. A late start hides real time |
| Move it to *Done* when it is really finished | Cycle Time, Lead Time and Throughput use this moment |
| Move it one step at a time, as things happen | Dragging it through every column at once shows zero time everywhere |
| Put the ticket key in the merge request title, like `SHOP-42 Add filters` | Streamline can then spot code written before the start |
| Mark a merge request as *draft* until it is ready | The review clock starts when it is ready |
| Keep merge requests small, also when a tool wrote the code | A small change can be read properly, and is reviewed sooner |
| Finish or unblock something before starting something new | Less open work means each thing finishes sooner |

## When things do not go to plan

| Situation | What to do | Why |
|---|---|---|
| You are **blocked** | Keep the ticket visible and mark it, or use a *Blocked* status listed as in progress | Sending it back hides it from Work in Progress and Work Item Age, yet its clock keeps running |
| Priorities change and it must **wait** | Move it back, and add a comment saying why | The time still counts, and the comment explains it later |
| You forgot to move it | Move it now and leave a comment | It will appear in [Check tickets](03-dashboard.md#check-tickets), which is fine |
| The ticket will **not be done** | Use a cancelled status that is not listed as done | Otherwise it counts as finished work |
| A finished ticket has a **new problem** | Open a new ticket. Reopen only if the original was never delivered | Reopening counts time from the first start and changes past figures |
| A ticket is **too big** | Split it into parts that each deliver something | Small tickets flow faster and are easier to review |

## Sprint habits

| Do | Why |
|---|---|
| Agree the sprint content before pressing start | Anything added later shows as *added later* |
| Complete the sprint in Jira on the day it ends | That moment decides what counted |
| Estimate tickets before they enter the sprint | Unestimated tickets add nothing to velocity |
| Leave unfinished tickets in and let Jira carry them over | Removing them hides them and flatters predictability |

## Bugs and incidents

| Do | Why |
|---|---|
| Use the *Bug* type for defects | Escaped Defects and Rework Rate count that type |
| Give real incidents a priority in PagerDuty | Alerts can then be left out of failure and recovery figures |
| Resolve an incident when service is back | Recovery Time stops there |

## A light routine

| When | Look at | Ask |
|---|---|---|
| Daily stand-up | Work Item Age | What is the oldest ticket, and who can help? |
| Retrospective | Cycle Time, Time in Status, Check tickets | Where did work wait? What will we change? |
| Once a month | Throughput, Change Failure Rate, Recovery Time | Is the trend going the right way? |

## Using the numbers fairly

- **Change one thing at a time**, then watch for a few weeks.
- **Read speed and quality together**: more releases are good only if the failure rate stays low.
- **Do not set a number as a target.** People will meet the number, not the goal.
- **Do not compare teams** with different work and workflows.
- **Never rank people.** If people fear the numbers, they will move tickets to please them, and you lose the truth.

---

[Manual home](README.md) · Previous: [How the numbers are calculated](05-how-metrics-are-calculated.md) · Next: [Problems and privacy](07-troubleshooting.md)

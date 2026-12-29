[Manual home](README.md) · Previous: [The dashboard](03-dashboard.md) · Next: [How the numbers are calculated](05-how-metrics-are-calculated.md)

# Sprints

![The sprints screen](images/sprints.png)

- The chart at the top compares what was planned with what was finished, for the last 12 sprints. It uses story points,
  or ticket counts if the team does not estimate. Click a bar to open that sprint.
- The list on the left can be searched by name or goal. The percentage is the sprint's predictability.
- The table shows every ticket. **added** marks tickets that joined after the start. A status in **green** was finished
  in time for this sprint; *Done* in white was finished after it closed.

## What each figure means

| Figure | Meaning |
|---|---|
| Velocity | Story points finished in the sprint. Tickets without points add nothing |
| Committed | Tickets in the sprint when it started (five minutes of grace) |
| Completed | Tickets done before the sprint closed |
| Carried over | Tickets not done in time |
| Added later | Tickets that joined after the start |
| Predictability | Share of committed tickets that were completed |
| Median cycle time | Middle cycle time of the completed tickets, **including carried-over ones** |

The sprint closes when someone completes it in Jira. If the team set a **Sprint close time**, that time on the same day
is used instead.

## A ticket that spans two sprints

A ticket is started three working days before the sprint ends and finished ten working days into the next one.

| | First sprint | Next sprint |
|---|---|---|
| Shown as | Carried over | Completed |
| Story points | Not counted | All counted here |
| Committed or added | As it joined this sprint | Committed, if it was in the sprint at its start |
| Cycle time | Not counted | 13 working days, counted here |

Points are never split between sprints.

## Good to know

- A ticket **taken out** of a sprint is no longer shown in it, because Jira no longer lists it there.
- Figures use the tickets as they are **now**. If a ticket is reopened or its points change later, an old sprint changes
  too.
- Sprints where your team had no tickets are left out. Future sprints are not shown.
- Only the issue types chosen for the team are counted.

---

[Manual home](README.md) · Previous: [The dashboard](03-dashboard.md) · Next: [How the numbers are calculated](05-how-metrics-are-calculated.md)

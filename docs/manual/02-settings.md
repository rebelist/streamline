[Manual home](README.md) · Previous: [Getting started](01-getting-started.md) · Next: [The dashboard](03-dashboard.md)

# Settings and sync

Settings has four parts: **Connections**, **Teams**, **Working time and sync**, and **Data**.

## 1. Connect your services

![The three connection cards](images/settings-connections.png)

| Service | Server address | Where to get the token |
|---|---|---|
| Jira (Data Center) | The address you use for Jira | Your picture → **Profile → Personal Access Tokens** |
| GitLab | `https://gitlab.com`, or your own server | **Preferences → Access tokens**, with only `read_api` |
| PagerDuty | `https://api.pagerduty.com` (EU: `https://api.eu.pagerduty.com`) | A read-only REST API key, or a user token from your profile |

1. Fill in the address and the token.
2. Press **Test**. It should say you are connected.
3. Press **Save**.

> [!IMPORTANT]
> For PagerDuty, use the `api.` address above, not the web address you open in your browser.

Each service is optional. A metric that needs a missing service says so instead of showing zero.

## 2. Describe your team

Press **Add team**. You can add several teams and switch between them at the top of the window.

<img src="images/settings-team.png" alt="The team form filled in with example values" width="620">

Where a box takes several values, separate them with commas or put each on its own line. Press **Save team** when
you are done.

### Jira

| Box | What to write |
|---|---|
| Project key | The letters before the number in a ticket: `SHOP` in `SHOP-42` |
| Board ID | The number after `rapidView=` in the board's address. Needed for sprints |
| Team field, Team value | The Jira field that names the team, and your team's name in it. Leave the value empty to include the whole project |
| Issue types | The kinds of ticket to count |
| Bug types | The kinds that are bugs |
| In-progress statuses | **Every** status where the work is under way, including review and testing |
| Done statuses | The statuses that mean finished. Leave out *Cancelled* and similar |
| Story points field | Leave empty; it is found by itself |
| Sprint close time | Optional. Work finished after this time on the sprint's last day does not count for that sprint |

> [!TIP]
> **In-progress statuses matter most.** If only *In Progress* is listed, a ticket waiting for code review is treated as
> not being worked on, and Work in Progress and Work Item Age are too low. Use the status names exactly as on your
> board. If a status was renamed, list the old name too, because the history keeps it.

### GitLab

| Box | What to write |
|---|---|
| Projects | One project per line: the part of the address after the server, such as `my-company/web/shop` |
| Production environment | The environment name for your live system. Find it in the project under **Operate → Environments** |
| Ignored reviewers | Usernames of bots, so their comments do not count as a review |

### PagerDuty

| Box | What to write |
|---|---|
| Service IDs | The last part of each service's address, such as `PABC123` |
| Real incidents | **Every incident**, or **Only those with a priority** to leave out monitoring alerts |
| Priorities that count | For example `P1, P2`. Empty means any priority |
| Urgency | All incidents, or only high urgency |
| Failure window (hours) | An incident this soon after a release counts as a failed release |

## 3. Set your working time

![Working time and sync settings](images/settings-working-time.png)

These settings decide what counts as time. Changing them recalculates the charts at once; no sync is needed.

| Box | Meaning |
|---|---|
| Time zone | Where the team works |
| Public holidays | Country code, with region if you like: `DE` or `DE-BY` |
| Working hours per day | How many hours make one working day |
| Workday starts and ends | Time outside these hours does not count |
| Working days | The days of the week the team works |
| History to load | How many months to download. Default: 12 |
| Automatic sync | Off, hourly, every 4 hours or daily, while the app is open |

## 4. Sync

Press **Sync now** at the top of the window.

```mermaid
flowchart TD
    S([Sync now]) --> Q{First time?}
    Q -- Yes --> F[Download the history you asked for]
    Q -- No --> C[Download only what changed]
    F --> M[(Saved on your Mac)]
    C --> M
    M --> D[Charts read the saved copy]
```

- The first sync can take several minutes. Later ones are much shorter.
- History is downloaded once. Closed sprints are not fetched again.
- Tickets that were deleted or moved out of the team in Jira are removed.
- If a service asks the app to slow down, it waits and tries again.
- If one service fails, the others still sync. Choose **Last sync had a problem · See details** to read why.
- Opening the app and looking at charts contacts nobody.

> [!NOTE]
> Changing a team's project, board or services clears that team's copy of that data. The next sync loads it again.

## 5. Manage your data

| Button | What it does |
|---|---|
| Show demo data | Switches to the made-up team |
| Delete synced data | Removes tickets, merge requests and incidents. Teams and tokens stay |
| Erase everything | Removes teams, tokens and data |

---

[Manual home](README.md) · Previous: [Getting started](01-getting-started.md) · Next: [The dashboard](03-dashboard.md)

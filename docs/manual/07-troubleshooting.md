[Manual home](README.md) · Previous: [Working with tickets](06-working-with-tickets.md)

# Problems and privacy

## Sync problems

Choose **Last sync had a problem · See details** at the top of the window. Each service reports on its own.

| Message | What to do |
|---|---|
| *rejected the token (401)* | The token is wrong or has expired. Create a new one and save it |
| *does not have permission for this (403)* | Your account cannot read what was asked. The message names the request; show it to your administrator |
| *could not find what was asked for (404)* | Check the server address, project paths, board ID and service IDs |
| *is rate limiting requests (429)* | Wait a while and sync again |
| *Could not reach …* | Check the address, your network and your VPN |
| *did not answer with JSON* | The address is probably a web or sign-in page, not the server itself |

After fixing the cause, press **Sync now** again. What was already downloaded is kept.

## A metric says "Not available"

| Message | What to do |
|---|---|
| *Connect … in Settings* | Add the address and token for that service |
| *Add GitLab projects* or *PagerDuty services* | Fill in the team form |
| *Run a sync to load data from …* | Press **Sync now** |
| *Run a sync to read commit dates from GitLab* | Press **Sync now**. The first time can take a while |
| *Run a sync to read change sizes from GitLab* | The same: GitLab is asked about each merged request once |
| *No stored incident has a priority* | Sync, or set **Real incidents** to **Every incident** |

## A number looks wrong

Press **Details** first: it shows exactly what was counted.

| You see | Likely cause |
|---|---|
| Work in Progress or Work Item Age is very low | Review and testing statuses are missing from **In-progress statuses** |
| Many tickets take almost no time | Tickets are moved after the work. See [Check tickets](03-dashboard.md#check-tickets) |
| No releases | The **Production environment** name does not match GitLab, or releases are not recorded as environments |
| Very high Change Failure Rate | Monitoring alerts are counted. Choose **Only those with a priority** |
| Merge requests look very large | They contain files written by a tool that GitLab does not mark as generated |
| No sprints | The **Board ID** is missing or wrong |
| No comparison with the period before | That period is older than the downloaded history |

## Common questions

**Do my settings survive an update?** Yes. Settings, tokens and data stay.

**Will syncing overload our servers?** The history is downloaded once, in pages of up to 100 items. Each merged request is also asked about once, for its first commit and size. Later syncs ask only
for what changed, and the app waits when a server asks it to.

**Can it change anything in Jira, GitLab or PagerDuty?** No. It only reads.

**Does it sync by itself?** Only if you turn on **Automatic sync**, and only while the app is open.

## Privacy and safety

| Topic | How it works |
|---|---|
| Tokens | Encrypted with a key held in the macOS Keychain. Never shown again, and only sent to the server you entered them for |
| Connections | Only to your Jira, GitLab and PagerDuty, over `https` |
| Usage data | None is collected |
| Your data | Stored in `~/Library/Application Support/Streamline/` |

> [!WARNING]
> The database holds ticket and merge request titles and usernames, and is **not** encrypted by itself. Keep FileVault
> turned on, and do not share the file.

---

[Manual home](README.md) · Previous: [Working with tickets](06-working-with-tickets.md)

---
name: codebase-weather
description: The weather over a codebase. Maps each region of a repository (a service, package or folder) to one of eight conditions by fixed rules over real evidence: thunderstorms for an open incident, rain for failing tests, a heat wave for a churn spike, fog for low coverage, snow for code nobody has touched in 90 days, wind for outdated dependencies, partly cloudy for flaky tests and sun for the rest. Outputs an interactive honeycomb weather map, a pull request comment and a JSON report, with the evidence behind every reading. Then checks its own past warnings against what actually happened and proposes better rules for a human to approve. Use for "where is the risk in this codebase?", a sprint review, a tech-debt conversation, a pull request check, or "how often is the forecast right?".
---

# Codebase Weather Report

A weather map of your codebase. Each region gets one condition by fixed rules, four readings (temperature, humidity, visibility and wind) and a four-week trend. Every reading cites its evidence. A source you do not have shows as "no reading", never as a guess.

## When to use

- Someone asks where the risk is in a codebase, or which areas need attention.
- A sprint review, an architecture review or a tech-debt conversation that needs one picture.
- A pull request: which regions does it touch, and what is the weather there?

## Run

Node 20 or newer. No dependencies, no network.

```bash
node scripts/cli.js demo --out weather                                   # the fictional Storefront monorepo
node scripts/cli.js collect --repo PATH --folders services --out data    # churn and frozen regions from git
node scripts/cli.js forecast --data data --out weather                   # the map for your data
node scripts/cli.js pr --data data --changed changed.txt --out weather   # the forecast for one pull request
node scripts/cli.js check --data data                                    # check gathered data first
```

| Output | What it is |
| --- | --- |
| `weather.html` | One offline page: the honeycomb map, a forecast panel per region (select a region to read it), the legend and The Record |
| `weather.md` / `pr-comment.md` | The report as markdown, or the forecast for the regions a pull request touches |
| `report.json` | Every region's condition, readings, reasons, history and trend |

## The rules

Full table in `references/rules.md`. Worst first:

| Condition | Fires when |
| --- | --- |
| Thunderstorm | An incident in the region was open during the week |
| Rain | At least one test is failing |
| Heat wave | At least 15 commits and at least twice the region's usual week |
| Fog | Line coverage under 50% |
| Snow | No commits for 90 days |
| Windy | 3 or more outdated dependencies (latest week only: a snapshot has no history) |
| Partly cloudy | At least one flaky test |
| Sunny | Nothing else fired |

Readings: temperature is 32 degrees plus one per commit this week, humidity is the share of flaky test files, visibility is line coverage and wind is one mph per outdated dependency.

## Did the weather come true? (calibration)

Replays the forecast over past weeks and checks each heat, fog, snow and wind warning against the trouble that followed. Full rules: `references/calibration.md`.

```bash
node scripts/cli.js calibrate-demo --out calibration                                     # 26 fictional weeks, four proposals judged
node scripts/cli.js grade --data history --out calibration                               # verdicts and track.json
node scripts/cli.js train-view --data history > train-view.json                          # what a proposer may see
node scripts/cli.js judge --data history --proposals proposals.json --ledger ledger.jsonl --out calibration
node scripts/cli.js promote --ledger ledger.jsonl --ids 1,4 --by "name of approver" --out weather-rules-1.1.json
node scripts/cli.js forecast --data data --rules weather-rules-1.1.json --track calibration/track.json --out weather
```

When asked how often the forecast is right, or to tune it:

1. **Gather history.** The same files as the weekly report, over as many weeks as you can (26 is good), plus `last_commit_by_week` in `churn.json` for snow. Then `outcomes.json`: incidents, escaped bugs and post-thaw breaks per region, each tagged with the conditions whose came-true rule it meets, each with a `ref` to its source. Never name people. Leave a tag off when the link is unclear.
2. **Grade.** Show the verdicts and the track record by region. Say plainly when a condition is still learning.
3. **Propose, if asked.** Read only `train-view` output. Never read the history folder or the verification page first; that spoils the hidden test. Up to five proposals, one rule each, with a reason from the weeks you saw.
4. **Judge.** Present every result, rejected ones too. A rejection is the system working.
5. **Stop.** Show the promote command and wait. Never run `promote` unless the user explicitly tells you to and names who approves it.

## Gathering (agents gather, rules decide)

Only `regions.json` is required. Gather what you can into the files in `references/data-contract.md`:

- `collect` writes `regions.json`, `churn.json` and `manifest.json` straight from git (commit times and paths only).
- Test results from CI (GitHub Actions, mabl, your test reports), coverage from your coverage tool, incidents from your incident tool and outdated dependencies from your package manager.

Never write a condition, a reading or a trend yourself: the engine does. Record where each file came from in `manifest.json` under `provenance`. Never name people.

## Human in the loop

The report is advisory. Show the map and The Record before sharing them anywhere, and end with "Draft, pending human review."

The rules only change through a human promotion. The AI may propose; the guards decide which proposals pass; a person promotes them into a new rules file, and the ledger records who and why.

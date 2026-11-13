---
name: codebase-weather
description: The weather over a codebase. Maps each region of a repository (a service, package or folder) to one of eight conditions by fixed rules over real evidence: thunderstorms for an open incident, rain for failing tests, a heat wave for a churn spike, fog for low coverage, snow for code nobody has touched in 90 days, wind for outdated dependencies, partly cloudy for flaky tests and sun for the rest. Outputs an interactive honeycomb weather map, a pull request comment and a JSON report, with the evidence behind every reading. Use for "where is the risk in this codebase?", a sprint review, a tech-debt conversation or a pull request check.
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

## Gathering (agents gather, rules decide)

Only `regions.json` is required. Gather what you can into the files in `references/data-contract.md`:

- `collect` writes `regions.json`, `churn.json` and `manifest.json` straight from git (commit times and paths only).
- Test results from CI (GitHub Actions, mabl, your test reports), coverage from your coverage tool, incidents from your incident tool and outdated dependencies from your package manager.

Never write a condition, a reading or a trend yourself: the engine does. Record where each file came from in `manifest.json` under `provenance`. Never name people.

## Human in the loop

The report is advisory. Show the map and The Record before sharing them anywhere, and end with "Draft, pending human review."

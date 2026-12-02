# The Codebase Weather Report

**Thunderstorms over checkout. Fog over payments. And up in admin, a deep freeze nobody has noticed since July.**

A weather map of your codebase. Every region gets one of eight conditions by fixed rules over real evidence (git history, test results, coverage, incidents and dependencies), four readings and a four-week trend. It runs on a pull request too, and tells the author exactly what weather their change is flying into.

[![CI](https://github.com/j-m-o/codebase-weather-report/actions/workflows/ci.yml/badge.svg)](https://github.com/j-m-o/codebase-weather-report/actions/workflows/ci.yml)

<p align="center">
  <img src="docs/weather.png" width="860" alt="The Codebase Weather Report: a honeycomb map of twelve regions with weather icons, and a storm warning panel for checkout showing 92 degrees, 18% humidity, 58% visibility, 2 mph wind and four weeks worsening">
</p>

<p align="center"><b><a href="https://j-m-o.github.io/codebase-weather-report/demo/weather.html">Open the live map</a></b> and select any region to read its forecast</p>

## Why this exists

Every engineering org has a dashboard that answers "where is the risk?" with forty charts and a legend. Everyone can read a weather map. A storm over checkout needs no onboarding, and neither does fog over the service with 41% coverage.

The forecast sits on top of the evidence, never instead of it. Conditions come from fixed rules, the same data always gives the same map and The Record shows the numbers behind every reading. A source you do not have shows as "no reading". The meteorologist does not guess.

## Run the demo

Node 20 or newer. No dependencies at runtime, no network.

```bash
node skills/codebase-weather/scripts/cli.js demo --out weather
```

Open `weather/weather.html` and select any region to read its forecast. A pre-rendered copy is in [`docs/demo/`](docs/demo/), with the [markdown report](docs/demo/weather.md) and a [pull request comment](docs/demo/pr-comment.md).

## The eight conditions

| Condition | Fires when | Level |
| --- | --- | --- |
| Thunderstorm | An incident in the region was open this week | warning |
| Rain | Tests are failing | warning |
| Heat wave | A churn spike: 15+ commits and twice the usual week | warning |
| Fog | Line coverage under 50% | advisory |
| Snow | No commits in 90 days | advisory |
| Windy | 3 or more outdated dependencies | advisory |
| Partly cloudy | Flaky tests | fair |
| Sunny | Nothing else fired | fair |

The readings: **temperature** is 32 degrees plus one per commit this week (zero commits is freezing), **humidity** is the share of flaky test files, **visibility** is line coverage and **wind** is one mph per outdated dependency. The full rules, thresholds and trend logic are in [`references/rules.md`](skills/codebase-weather/references/rules.md).

## On your own repository

```bash
# Churn and frozen regions straight from git: one region per folder under services/
node skills/codebase-weather/scripts/cli.js collect --repo ../your-repo --folders services --out weather-data

# Add tests.json, coverage.json, incidents.json and dependencies.json if you have them
node skills/codebase-weather/scripts/cli.js check --data weather-data
node skills/codebase-weather/scripts/cli.js forecast --data weather-data --out weather
```

The collector reads commit times and file paths only. It never reads authors, so nobody ends up named on a weather map. The file shapes are in [`references/data-contract.md`](skills/codebase-weather/references/data-contract.md).

## On every pull request

A native GitHub Action (JavaScript, no container) maps the changed files to regions and posts one advisory comment, updated in place on every push:

> This change flies into **thunderstorms over `checkout`**. INC-07 is open, and 3 tests are failing this week.

Copy [`examples/weather-pr.yml`](examples/weather-pr.yml) into `.github/workflows/`. It needs `pull-requests: write`. Pull requests from forks get a read-only token, so their forecast goes to the job summary instead, and the workflow never uses `pull_request_target`. The Action only ever edits a comment its own bot wrote.

## Did the weather come true?

A forecast that is never checked is still guessing. Calibration replays the forecast over past weeks, each read exactly as the weekly report would have read it then, and checks every heat, fog, snow and wind warning against the trouble that followed.

<p align="center"><img src="docs/calibration/verification.png" width="860" alt="Did the weather come true: heat wave too noisy at 6 of 14, fog too quiet with 4 escaped bugs missed, snow trusted at 3 of 4, wind still learning, and a track record for each region"></p>

Then the forecast recalibrates itself, the safe way. An AI proposes rule changes from the weeks it is allowed to see. The rules replay every region and week and judge each proposal: fog is a guardian and may never miss more, four recent weeks stay hidden from the proposer, nothing that was read right may be read wrong, and there must be a real gain. Only a human promotes a passing change into a new rules file, and a hash-chained ledger records why.

<p align="center"><img src="docs/calibration/recalibration.png" width="860" alt="Four proposals judged: raising the heat surge line and the fog line pass and await a human; lowering the fog line is refused for blinding the guardian; warning on snow sooner is caught by the hidden weeks"></p>

```bash
npm run calibrate
```

In the bundled 26 weeks, two proposals pass and two are refused:

- **Lower the fog line to 40%.** Fewer warnings, but it would have stayed silent before the escaped refund bug in payments. A guardian may never miss more to look tidier.
- **Warn about snow after 75 days.** Better on every week the proposer could see. The four hidden weeks show it fits the past, not the future.

Storm and rain are not graded: they report what is happening, not what will. Heat, snow and wind are graded only on their warnings, because incidents have many causes. Each region also gets a track record, so the weekly report (and WREL) can say "Heat warnings here came true 2 of 3 times." Full rules in [references/calibration.md](skills/codebase-weather/references/calibration.md). Pre-rendered pages in [`docs/calibration/`](docs/calibration/verification.md).

## As an agent skill

`skills/codebase-weather/` is a standard `SKILL.md` skill. Build the upload zip with `npm run package`. An agent with GitHub, CI, coverage, incident and package connectors gathers the raw numbers, the engine decides the weather and a person decides what to do about it. The agent definition is in [`agents/codebase-weather.md`](agents/codebase-weather.md).

Agents gather, rules decide, a human approves. The agent never forecasts.

## Why TypeScript

The rest of this series is standard-library Python. This one is TypeScript on purpose: it reads JavaScript and TypeScript codebases more often than not, it ships a native GitHub Action and its map is an interactive page. The same principle holds in both languages: no runtime dependencies. TypeScript is a build-time tool only; what ships is plain JavaScript that runs on any Node from 20 up, and the tests run the TypeScript directly with Node's built-in test runner.

## What's in the box

| Path | What it is |
| --- | --- |
| `src/rules.ts` | The eight rules, thresholds and trend logic |
| `src/report.ts` | Builds the report: readings, headlines, the featured region, changed-path mapping |
| `src/contract.ts` | The data contract checker |
| `src/collect.ts` | Churn and last commits from git history |
| `src/render.ts` / `src/icons.ts` | The honeycomb map page, the markdown comment and the weather icons |
| `src/action.ts` | The GitHub Action: the only file that talks to the network, and only to the GitHub API |
| `src/calibrate.ts` / `src/calibrate-render.ts` | Calibration: replay, grading, verdicts, track records, the guarded retune loop, the ledger and promotion, and their pages |
| `src/cli.ts` | The command line |
| `skills/codebase-weather/scripts/` | The compiled JavaScript the skill and the Action run |
| `test/` | 59 tests: every rule, the trend, the contract, a real git repository built on the fly, the Action against a stand-in GitHub API, and calibration's grading, guards, ledger and promotion |

## Roadmap

- **v1.1** (this release) Did the weather come true: calibration, track records and the guarded retune loop.
- **v1.2** More collectors: test results from [GitHub Actions](https://github.com/features/actions) and [mabl](https://www.mabl.com), coverage from lcov and Cobertura, incidents from your incident tool, outdated dependencies from `npm outdated`.
- **v1.3** A weekly forecast posted to [Slack](https://slack.com), a history collector for calibration, and the map as a GitHub Pages site that updates on every merge.
- **v2** Bug Migration Forecast with the Bug Bestiary, and Release City Weather. (WREL Weather, where Clyde reads this forecast on the air, shipped as [its own repo](https://github.com/j-m-o/wrel-weather).)

## Related

- [Release Radio](https://github.com/j-m-o/release-radio): your release report as a 1940s radio broadcast.
- [Quality Tea Leaves](https://github.com/j-m-o/quality-tea-leaves): a tarot reading of your quality metrics.
- [Bug Bestiary](https://github.com/j-m-o/bug-bestiary): your bugs as a conservation field guide.

## License

Copyright (c) 2026 Jessica Mosley. All rights reserved. See [NOTICE.md](NOTICE.md).

Created by Jessica Mosley | [LinkedIn](https://www.linkedin.com/in/jessmosley/) | [GitHub](https://github.com/j-m-o/)

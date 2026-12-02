# Changelog

## 1.1.0 (2026-12-02)

- **Did the weather come true?** `grade` replays the forecast over past weeks, each read as the weekly report would have read it, and checks every heat, fog, snow and wind warning against the trouble that followed within 28 days. Verdicts: trusted, too noisy, too quiet (fog only) or still learning. Storm and rain are not graded: they report the present.
- **Track records.** `track.json` per region and condition. `forecast --track` adds "Heat warnings here came true 2 of 3 times" to each region's panel, ready for WREL to read on air.
- **Recalibrating the forecast.** `judge` replays proposed rule changes with AI Assurance Loop's guards: fog is a guardian and may never miss more, four hidden holdout weeks, no regressions, real gain, a budget of five. `train-view` is all a proposer may see; `suggest` is a plain proposer with the same blind spot.
- **Ledger and promotion.** Append-only, hash-chained `ledger.jsonl` with `verify`. `promote` needs a named approver and writes a new rules file; `forecast --rules` reads with it. Reports now carry `rulesVersion`.
- A fictional 26-week calibration history that ends on the weekly demo's four weeks, with four proposals: two pass, one is refused for blinding the guardian, one is caught by the hidden weeks.
- 28 new tests.

## 1.0.0 (2026-11-13)

- Eight conditions by fixed rules over git history, test results, coverage, incidents and dependencies: thunderstorm, rain, heat wave, fog, snow, windy, partly cloudy and sunny.
- Four readings per region (temperature, humidity, visibility and wind), a four-week history and a trend counted from the first week that moved.
- No reading instead of a guess: a rule that needs a missing source cannot fire, and a weekly source on a different calendar is set aside.
- An interactive offline honeycomb map with a forecast panel per region, the legend and The Record.
- A git collector that reads commit times and paths only, never authors.
- A native GitHub Action that posts one advisory comment per pull request, updated in place, with fork pull requests sent to the job summary.
- TypeScript source with no runtime dependencies, compiled JavaScript for the skill and the Action, 31 tests on Node's built-in runner and CI on Node 22 and 24.

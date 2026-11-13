# Changelog

## 1.0.0 (2026-11-13)

- Eight conditions by fixed rules over git history, test results, coverage, incidents and dependencies: thunderstorm, rain, heat wave, fog, snow, windy, partly cloudy and sunny.
- Four readings per region (temperature, humidity, visibility and wind), a four-week history and a trend counted from the first week that moved.
- No reading instead of a guess: a rule that needs a missing source cannot fire, and a weekly source on a different calendar is set aside.
- An interactive offline honeycomb map with a forecast panel per region, the legend and The Record.
- A git collector that reads commit times and paths only, never authors.
- A native GitHub Action that posts one advisory comment per pull request, updated in place, with fork pull requests sent to the job summary.
- TypeScript source with no runtime dependencies, compiled JavaScript for the skill and the Action, 31 tests on Node's built-in runner and CI on Node 22 and 24.

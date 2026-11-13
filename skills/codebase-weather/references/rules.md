# The rules

Each region is checked against every rule for the week. The worst condition that fires is the region's weather; the others are listed as "also this week". A rule that needs a source you did not provide cannot fire. The thresholds live in `RULES` in `src/rules.ts`.

## Conditions, worst first

| Condition | Level | Fires when | Needs |
| --- | --- | --- | --- |
| Thunderstorm | warning | An incident for the region was open at any point in the week | incidents |
| Rain | warning | At least one failing test that week | tests |
| Heat wave | warning | At least 15 commits, and at least twice the mean of the other weeks in the window | churn |
| Fog | advisory | Line coverage under 50% | coverage |
| Snow | advisory | No commits in the 90 days before the end of the week (or the report date, for the latest week) | churn |
| Windy | advisory | 3 or more outdated dependencies. Latest week only: dependencies are a snapshot with no history | dependencies |
| Partly cloudy | fair | At least one flaky test that week | tests |
| Sunny | fair | Nothing else fired | none |

A sunny region with no test or coverage data says so: "Sunny, as far as the instruments can tell."

## Readings

| Reading | Meaning |
| --- | --- |
| Temperature | 32 degrees plus one per commit this week, capped at 140. Zero commits is freezing |
| Humidity | Flaky test files as a share of all test files |
| Visibility | Line coverage |
| Wind | One mph per outdated dependency |

Any reading without its source is "No reading".

## Trend

The weather is worked out for every week in the window (without wind, which has no history). If the latest week is worse than where the run started, the region is worsening, counted from the first week that moved: three sunny weeks and one storm is "worsening for 1 week". Better is improving. Otherwise steady.

## The featured region

The worst condition, then the highest temperature, then alphabetical.

## Pull requests

Changed files map to the region with the longest matching path prefix. The comment leads with the worst region the change touches and lists the rest, worst first.

# Calibration: did the weather come true?

Calibration replays the weekly forecast over past weeks, checks each warning against the trouble that followed, and judges proposed rule changes. Agents gather, rules decide, a human promotes.

## What is graded

Only conditions that look ahead. Storm and rain report what is happening now (an open incident, failing tests), so there is nothing to check later.

| Condition | Came true when | Misses counted | Rule it tunes |
| --- | --- | --- | --- |
| Heat wave | An incident opens in that region | No | `heatMin`, `heatRatio` |
| Fog | A bug escapes in that region: an incident, or tests failing that were not failing before | Yes (guardian) | `fogBelow` |
| Snow | The region breaks when someone finally changes it | No | `freezeDays` |
| Windy | A dependency-related incident or failure in that region | No | `windAt` |
| Partly cloudy | Not graded: Flaky Test Investigator covers flakiness | | |

Heat, snow and wind are graded only on their warnings. Incidents have many causes, so a quiet heat gauge is not a miss. Fog is different: escaped bugs are its whole job, so fog is charged for every escaped bug it did not warn about.

## How each past week is replayed

Each week is read exactly as the weekly report would have read it then: a 4-week window ending that week, with the rules being tested.

- **Heat** needs `churn.json` weekly counts. The first week has no baseline and no reading.
- **Fog** needs `coverage.json` for that week.
- **Snow** needs `last_commit_by_week` in `churn.json`: the last commit as of each week's end. Without it, snow has no reading. Gather it with `git log -1 --before=<week end> -- <paths>` per region and week.
- **Wind** needs `weekly` in `dependencies.json`: outdated counts recorded in past weeks. Dependencies are a snapshot, so wind can only be graded from the week you start recording. Until 8 weeks are recorded it is still learning.

## Grading (window: 28 days)

For each condition, region and week:

| Outcome | Rule |
| --- | --- |
| Came true | It warned, and its trouble reached that region during the week or within 28 days after |
| False alarm | It warned, and no trouble arrived by the end of the window |
| Missed (fog only) | An escaped bug no fog warning foresaw, charged to the week on watch: the latest one before it |
| Unwarned | The same for heat, snow and wind. Not counted against them in verdicts, but replay counts it so a change that silences a warning that came true shows as a loss |
| Quiet, and rightly so | No warning and nothing charged |
| No reading | The source it needs is missing. Not counted |
| Pending | Its 28 days are not over. Not counted |

## Verdicts

| Verdict | When |
| --- | --- |
| Still learning | Fewer than 8 weeks with a reading, or fewer than 8 settled region-weeks |
| Too quiet (fog only) | More than 25% of escaped bugs were missed |
| Too noisy | Fewer than half of its warnings came true |
| Trusted | Otherwise |

## Track records

`grade` writes `track.json`: for each region, how many of each condition's warnings came true. Conditions still learning are left out. Read the weekly report with `--track track.json` and each region's panel says "Heat warnings here came true 2 of 3 times." WREL can read the same line on air.

## Retuning

A proposal changes one rule and must say why:

```json
{"proposer": "AI proposer", "proposals": [
  {"id": 1, "rule": "heatRatio", "from": 2, "to": 2.5, "why": "..."}]}
```

**A proposer sees training weeks only.** Give an AI proposer the output of `train-view`, never the history folder or the verification page. The 4 most recent settled weeks are the holdout; only the rules open them. `suggest` is a plain proposer with the same blind spot.

Each proposal is replayed over every region and week, and must pass every guard:

| Guard | Fails when |
| --- | --- |
| Valid | Not a weather rule, no reason given, a negative value, `fogBelow` above 1, or `from` does not match the current rules (stale) |
| Budget | More than 5 proposals in one run |
| Guardian | Fog would miss more escaped bugs than before, anywhere in the history |
| Hidden weeks | Fewer holdout region-weeks would be read right |
| No regressions | Any training region-week read right before (came true, or quiet and right) is read wrong or unwarned after |
| Real gain | Training region-weeks read right do not increase |

All failed guards are reported. A run with at least one pass ends at `AWAITING_HUMAN_PROMOTION`, otherwise `NOTHING_TO_PROMOTE`. These are AI Assurance Loop's guards, applied to weather rules.

## Ledger and promotion

`ledger.jsonl` is append-only and hash-chained; `verify` checks it. `promote` needs `--by` naming who approved it, takes only passed proposals from the latest run (one per rule), refuses a ledger that does not verify, and writes a new rules file with the next version. The current rules are never overwritten. Read the weekly report with `--rules weather-rules-1.1.json`.

## Limits

- Region-weeks are not independent: one long fog spell before one escaped bug counts as several warnings that came true. Compare conditions with care.
- The grading is only as honest as the outcome tagging. Review the tags, not just the scores.
- Only thresholds are tuned. The 4-week window and the 28-day check are fixed.

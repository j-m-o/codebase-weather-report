# Recalibrating the forecast

Status: **AWAITING_HUMAN_PROMOTION**. The AI may propose. The rules decide. Only a human promotes.

Proposals came from: AI proposer (Claude), reading the training weeks only.

## 1. Raise the surge line from 2x to 2.5x a usual week (passed, awaiting a human)

*Why:* Most heat warnings were busy weeks that passed quietly. Every one that came true was 3x a usual week or more.

| Replayed over 17 weeks | Now | Proposed |
| --- | --- | --- |
| Warnings that came true | 5 | 5 |
| False alarms | 8 | 1 |
| Hidden weeks right | 47 | 47 |

- Pass: The 4 hidden weeks held: 47 right before, 47 now
- Pass: No region-week read right before is read wrong now
- Pass: 7 more region-weeks read right

## 2. Lower the fog line from 50% to 40% coverage (rejected by the rules)

*Why:* Payments has sat in fog for months. A warning that never lifts stops being heard; a lower line would save it for the worst regions.

| Replayed over 17 weeks | Now | Proposed |
| --- | --- | --- |
| Warnings that came true | 6 | 0 |
| False alarms | 1 | 0 |
| Escaped bugs missed | 4 | 5 |
| Hidden weeks right | 47 | 47 |

- Fail: A guardian condition may never miss more to look tidier: it would have stayed silent before the escaped refund bug that charged partial refunds twice in payments on August 21
- Pass: The 4 hidden weeks held: 47 right before, 47 now
- Fail: 1 region-week read right before is read wrong now
- Fail: No region-week is read better

## 3. Lower the freeze line from 90 to 75 frozen days (rejected by the rules)

*Why:* Every thawed region that broke had been frozen 75 days or more.

| Replayed over 17 weeks | Now | Proposed |
| --- | --- | --- |
| Warnings that came true | 3 | 8 |
| False alarms | 0 | 0 |
| Hidden weeks right | 47 | 45 |

- Fail: The hidden weeks fell from 47 right to 45: it fits the past, not the future
- Pass: No region-week read right before is read wrong now
- Pass: 1 more region-week read right

## 4. Raise the fog line from 50% to 55% coverage (passed, awaiting a human)

*Why:* Most of the bugs fog missed came out of regions sitting just above the line, at 52% to 57% coverage.

| Replayed over 17 weeks | Now | Proposed |
| --- | --- | --- |
| Warnings that came true | 6 | 10 |
| False alarms | 1 | 1 |
| Escaped bugs missed | 4 | 2 |
| Hidden weeks right | 47 | 47 |

- Pass: Guardian check: fog misses no more bugs than before
- Pass: The 4 hidden weeks held: 47 right before, 47 now
- Pass: No region-week read right before is read wrong now
- Pass: 2 more region-weeks read right

## To promote

Nothing changes the forecast by itself. If you agree:

```
node skills/codebase-weather/scripts/cli.js promote --ledger ledger.jsonl --ids 1,4 --by "your name" --out weather-rules-1.1.json
```

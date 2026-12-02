# Did the weather come true? Storefront monorepo

26 weeks replayed, 21 settled, each warning checked 28 days later. Rules 1.0. Graded Nov 13, 2026.

**18 of 29 warnings came true.** 11 false alarms, 4 escaped bugs missed by fog.

| Condition | Verdict | Came true | False alarms | Missed | Warns at |
| --- | --- | --- | --- | --- | --- |
| Heat wave | too noisy | 6 of 14 | 8 | not graded | 15+ commits and 2x a usual week |
| Fog (guardian) | too quiet | 9 of 11 | 2 | 4 | Line coverage below 50% |
| Snow | trusted | 3 of 4 | 1 | not graded | No commits for 90 days |
| Windy | still learning | 0 of 0 | 0 | not graded | 3+ outdated dependencies |

## What counts as coming true

- **Heat wave:** An incident opens in that region.
- **Fog:** A bug escapes in that region: an incident, or tests failing that were not failing before.
- **Snow:** The region breaks when someone finally changes it.
- **Windy:** A dependency-related incident or failure in that region.

Storm and rain are not graded: they report what is happening, not what will.

> Advisory only. A human reviews this before it is shared or acted on.

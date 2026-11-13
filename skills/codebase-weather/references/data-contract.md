# Data contract

One folder of JSON files. Only `regions.json` is required. A file that is missing gives "no reading" for what it would have measured; a file that fails the contract is set aside the same way, and the report says why. Weekly files must use the report's weeks (Mondays, UTC, oldest first); one on a different calendar is set aside rather than misread.

## manifest.json

```json
{"subject": "Storefront monorepo", "as_of": "2026-11-13T22:00:00Z", "weeks": ["2026-10-19", "2026-10-26", "2026-11-02", "2026-11-09"],
 "provenance": {"churn": {"source": "git log", "fetched_at": "2026-11-13T22:00:00Z"}}}
```

## regions.json (required)

```json
{"regions": [{"id": "checkout", "paths": ["services/checkout"]}, {"id": "payments", "paths": ["services/payments", "libs/billing"]}]}
```

`collect --folders services` writes one region per folder under `services/`.

## churn.json

```json
{"weeks": ["2026-10-19", "2026-10-26", "2026-11-02", "2026-11-09"],
 "regions": {"checkout": {"weekly": [18, 22, 26, 60], "last_commit_at": "2026-11-13T16:55:00Z"}}}
```

`collect` writes this from git. `last_commit_at` is `null` for a region with no commits on record.

## tests.json

```json
{"weeks": ["2026-10-19", "2026-10-26", "2026-11-02", "2026-11-09"],
 "regions": {"checkout": {"test_files": 17, "failing": [0, 2, 3, 3], "flaky": [1, 1, 3, 3]}}}
```

Failing and flaky are counts of tests on the main branch at the end of each week. A test that failed and then passed on retry is flaky, not failing.

## coverage.json

```json
{"weeks": ["2026-10-19", "2026-10-26", "2026-11-02", "2026-11-09"], "regions": {"checkout": [0.61, 0.60, 0.59, 0.58]}}
```

Line coverage from 0 to 1, one per week.

## incidents.json

```json
{"incidents": [{"id": "INC-07", "region": "checkout", "opened_at": "2026-11-10T10:12:00Z", "resolved_at": null}]}
```

## dependencies.json

```json
{"regions": {"api-gateway": {"outdated": 4, "major_behind": 2}}}
```

A snapshot of today, from `npm outdated`, Dependabot or your package manager.

## Never include

Names, emails or handles of people. Commit messages. Anything secret.

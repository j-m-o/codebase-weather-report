// Builds the demo data: the fictional Storefront monorepo from the mockup, four weeks ending
// Friday, November 13, 2026. Deterministic. Run: node scripts/make-demo.ts
// Codebase Weather Report, created by Jessica Mosley | LinkedIn: https://www.linkedin.com/in/jessmosley/ | GitHub: https://github.com/j-m-o/

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "skills", "codebase-weather", "assets", "demo");
const weeks = ["2026-10-19", "2026-10-26", "2026-11-02", "2026-11-09"];
const ids = ["search", "catalog", "cart", "notifications", "checkout", "payments", "accounts", "inventory",
  "recommend", "api-gateway", "shipping", "admin"];

//            commits per week   last commit           test files  failing        flaky          coverage                   outdated
const D: Record<string, [number[], string, number, number[], number[], number[], number]> = {
  search:          [[12, 10, 14, 11], "2026-11-12T15:20:00Z", 14, [0, 0, 0, 0], [0, 0, 0, 0], [0.82, 0.83, 0.82, 0.84], 1],
  catalog:         [[9, 11, 8, 10], "2026-11-13T10:05:00Z", 12, [0, 0, 0, 0], [0, 1, 1, 2], [0.74, 0.74, 0.75, 0.75], 0],
  cart:            [[14, 12, 15, 13], "2026-11-12T18:40:00Z", 16, [0, 0, 0, 0], [1, 0, 1, 1], [0.79, 0.78, 0.79, 0.8], 1],
  notifications:   [[5, 6, 4, 6], "2026-11-11T09:30:00Z", 8, [0, 0, 0, 0], [0, 0, 0, 0], [0.71, 0.72, 0.72, 0.73], 0],
  checkout:        [[18, 22, 26, 60], "2026-11-13T16:55:00Z", 17, [0, 2, 3, 3], [1, 1, 3, 3], [0.61, 0.6, 0.59, 0.58], 2],
  payments:        [[8, 9, 7, 8], "2026-11-10T13:15:00Z", 11, [0, 0, 0, 0], [0, 0, 0, 0], [0.43, 0.42, 0.41, 0.41], 1],
  accounts:        [[7, 8, 9, 10], "2026-11-13T11:45:00Z", 10, [0, 0, 1, 2], [0, 0, 0, 0], [0.66, 0.66, 0.65, 0.65], 0],
  inventory:       [[6, 5, 7, 6], "2026-11-12T08:10:00Z", 9, [0, 0, 0, 0], [0, 0, 0, 0], [0.77, 0.77, 0.78, 0.78], 0],
  recommend:       [[10, 12, 11, 69], "2026-11-13T17:30:00Z", 7, [0, 0, 0, 0], [0, 0, 0, 0], [0.68, 0.67, 0.64, 0.62], 1],
  "api-gateway":   [[4, 5, 3, 4], "2026-11-09T14:00:00Z", 6, [0, 0, 0, 0], [0, 0, 0, 0], [0.7, 0.7, 0.7, 0.7], 4],
  shipping:        [[7, 6, 8, 7], "2026-11-12T12:25:00Z", 9, [1, 1, 0, 1], [0, 0, 0, 0], [0.69, 0.69, 0.7, 0.7], 0],
  admin:           [[0, 0, 0, 0], "2026-07-12T10:00:00Z", 5, [0, 0, 0, 0], [0, 0, 0, 0], [0.55, 0.55, 0.55, 0.55], 2],
};

const fetched = "2026-11-13T22:00:00Z";
const files: Record<string, unknown> = {
  manifest: {
    subject: "Storefront monorepo", as_of: "2026-11-13T22:00:00Z", weeks,
    provenance: Object.fromEntries(["regions", "churn", "tests", "coverage", "incidents", "dependencies"].map((s) => [s, { source: `${s} (demo)`, fetched_at: fetched }])),
  },
  regions: { regions: ids.map((id) => ({ id, paths: [`services/${id}`] })) },
  churn: { weeks, regions: Object.fromEntries(ids.map((id) => [id, { weekly: D[id]![0], last_commit_at: D[id]![1] }])) },
  tests: { weeks, regions: Object.fromEntries(ids.map((id) => [id, { test_files: D[id]![2], failing: D[id]![3], flaky: D[id]![4] }])) },
  coverage: { weeks, regions: Object.fromEntries(ids.map((id) => [id, D[id]![5]])) },
  incidents: {
    incidents: [
      { id: "INC-06", region: "checkout", opened_at: "2026-11-03T14:05:00Z", resolved_at: "2026-11-04T09:40:00Z" },
      { id: "INC-07", region: "checkout", opened_at: "2026-11-10T10:12:00Z", resolved_at: null },
    ],
  },
  dependencies: { regions: Object.fromEntries(ids.map((id) => [id, { outdated: D[id]![6], major_behind: D[id]![6] > 2 ? 2 : 0 }])) },
};

mkdirSync(OUT, { recursive: true });
for (const [name, data] of Object.entries(files)) writeFileSync(join(OUT, `${name}.json`), JSON.stringify(data, null, 2) + "\n");
console.log(`Wrote demo data to ${OUT}`);

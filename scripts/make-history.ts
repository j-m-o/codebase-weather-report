// Builds the calibration demo: 26 weeks of fictional Storefront history, ending with the same
// four weeks as the weekly demo, plus the outcomes that followed and four proposals from an AI
// proposer. Deterministic. Run: node scripts/make-history.ts
// Codebase Weather Report, created by Jessica Mosley | LinkedIn: https://www.linkedin.com/in/jessmosley/ | GitHub: https://github.com/j-m-o/

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DEMO = join(ROOT, "skills", "codebase-weather", "assets", "demo");
const OUT = join(ROOT, "skills", "codebase-weather", "assets", "calibration-demo");
const DAY = 86_400_000;
const N = 26;
const START = Date.parse("2026-05-18T00:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString().replace(".000Z", "Z");
const weeks = Array.from({ length: N }, (_, k) => iso(START + 7 * k * DAY).slice(0, 10));
const at = (k: number, day = 2, hour = 14) => iso(START + (7 * k + day) * DAY + hour * 3_600_000);
const load = (name: string) => JSON.parse(readFileSync(join(DEMO, `${name}.json`), "utf8"));

const regionsFile = load("regions");
const ids: string[] = regionsFile.regions.map((r: { id: string }) => r.id);
const churn4 = load("churn").regions, tests4 = load("tests").regions, cov4 = load("coverage").regions, deps4 = load("dependencies").regions;

/** 22 earlier weeks from a steady baseline with marked weeks set by hand, then the demo's four. */
function series(id: string, base: number[], marks: Record<number, number>, last4: number[]): number[] {
  const early = Array.from({ length: N - 4 }, (_, k) => marks[k] ?? base[k % base.length]!);
  return [...early, ...last4];
}

// Commits per week. Heat spikes that came true are 3x or more; false alarms sit between 2x and 2.5x.
const COMMITS: Record<string, [number[], Record<number, number>]> = {
  search: [[12, 11, 13, 12], { 2: 26, 9: 40 }],
  catalog: [[10, 9, 11, 10], { 8: 22 }],
  cart: [[13, 12, 14, 13], { 3: 28, 18: 45 }],
  notifications: [[5, 6, 5, 6], {}],
  checkout: [[20, 19, 21, 20], { 5: 70, 11: 45 }],
  payments: [[8, 7, 9, 8], { 12: 30 }],
  accounts: [[8, 7, 8, 9], { 15: 17 }],
  inventory: [[6, 5, 6, 7], { 10: 20 }],
  recommend: [[11, 10, 12, 11], { 2: 24, 14: 45 }],
  "api-gateway": [[4, 5, 4, 3], {}],
  shipping: [[7, 6, 7, 8], { 13: 16 }],
  admin: [[3, 2, 4, 3], {}],
};
// Frozen spells: no commits between these week indices (inclusive), and the last commit before them.
const FROZEN: Record<string, { from: number; to: number; last: string }> = {
  "api-gateway": { from: 0, to: 5, last: "2026-03-20T11:00:00Z" },
  inventory: { from: 0, to: 3, last: "2026-03-25T09:00:00Z" },
  notifications: { from: 0, to: 9, last: "2026-04-22T16:00:00Z" },
  admin: { from: 8, to: 25, last: "2026-07-12T10:00:00Z" },
};

// Line coverage. Payments sits in fog; accounts dips just above the fog line when its bugs escaped.
const COVERAGE: Record<string, [number[], Record<number, number>]> = {
  search: [[0.82, 0.83], {}], catalog: [[0.74, 0.75], {}], cart: [[0.78, 0.79], { 7: 0.57 }], notifications: [[0.71, 0.72], {}],
  checkout: [[0.61, 0.6], {}], accounts: [[0.66, 0.65], { 10: 0.53, 11: 0.52, 12: 0.54, 15: 0.53 }], inventory: [[0.77, 0.78], {}],
  recommend: [[0.68, 0.69], {}], "api-gateway": [[0.7, 0.7], {}], shipping: [[0.69, 0.7], { 5: 0.58 }], admin: [[0.55, 0.55], {}],
  payments: [[0.56, 0.57], Object.fromEntries(Array.from({ length: 12 }, (_, i) => [10 + i, [0.47, 0.46, 0.45, 0.46][i % 4]!]))],
};

const churn: Record<string, unknown> = {}, coverage: Record<string, number[]> = {}, tests: Record<string, unknown> = {}, deps: Record<string, unknown> = {};
for (const id of ids) {
  const [base, marks] = COMMITS[id]!;
  const weekly = series(id, base, marks, churn4[id].weekly);
  const f = FROZEN[id];
  if (f) for (let k = f.from; k <= Math.min(f.to, N - 5); k++) weekly[k] = 0;
  // The last commit as of each week's end: within the week if it had commits, else carried forward.
  let last: string | null = f && f.from === 0 ? f.last : iso(START - 3 * DAY);
  const byWeek = weekly.map((n, k) => {
    if (f && k === f.from && f.from > 0) last = f.last;
    if (n > 0 && !(f && k >= f.from && k <= f.to)) last = k >= N - 4 && churn4[id].last_commit_at && Date.parse(churn4[id].last_commit_at) < START + 7 * (k + 1) * DAY
      ? churn4[id].last_commit_at : iso(START + (7 * k + 4) * DAY + 15 * 3_600_000);
    return last;
  });
  churn[id] = { weekly, last_commit_at: churn4[id].last_commit_at, last_commit_by_week: byWeek };
  const [cb, cm] = COVERAGE[id]!;
  coverage[id] = series(id, cb, cm, cov4[id]);
  const t = tests4[id];
  tests[id] = { test_files: t.test_files, failing: [...Array(N - 4).fill(0), ...t.failing], flaky: [...Array(N - 4).fill(0), ...t.flaky] };
  // Outdated dependencies were only recorded for the last five weeks.
  deps[id] = { ...deps4[id], weekly: [...Array(N - 5).fill(null), deps4[id].outdated, deps4[id].outdated, deps4[id].outdated, deps4[id].outdated, deps4[id].outdated] };
}

type Ev = { id: string; region: string; at: string; conditions: string[]; summary: string; ref: string };
const raw: [string, number, string[], string][] = [
  // heat: incidents after the busiest weeks
  ["checkout", 6, ["heat"], "Checkout outage after the promotions release"],
  ["search", 10, ["heat"], "Search results timed out under the new ranking"],
  ["payments", 13, ["heat", "fog"], "The escaped refund bug that charged partial refunds twice"],
  ["recommend", 15, ["heat"], "Recommendations served stale stock"],
  ["cart", 19, ["heat"], "Cart totals dropped discounts"],
  ["catalog", 20, ["heat"], "Catalog images failed to load"],
  ["checkout", 24, ["heat"], "INC-06: card payments declined"],
  ["checkout", 25, ["heat"], "INC-07: checkout errors after deploy"],
  // fog: escaped bugs
  ["payments", 19, ["fog"], "The escaped bug that rounded refund currency wrongly"],
  ["accounts", 11, ["fog"], "The escaped bug that expired password reset emails early"],
  ["accounts", 15, ["fog"], "The escaped bug that duplicated saved addresses"],
  ["cart", 7, ["fog"], "The escaped bug that let the quantity field accept negatives"],
  ["shipping", 5, ["fog"], "The escaped bug that put delivery estimates a day off"],
  // snow: thawed code that broke on its first change
  ["api-gateway", 6, ["snow", "heat"], "Gateway routing broke on its first change in months"],
  ["notifications", 10, ["snow"], "Notification templates broke after the thaw"],
  ["inventory", 4, ["snow"], "Stock sync broke on the first change after a long freeze"],
];
const events: Ev[] = raw.map(([region, k, conditions, summary], i) => ({
  id: `EV-${String(i + 1).padStart(2, "0")}`, region, at: at(k, 2 + (i % 3)), conditions, summary, ref: `outcomes/${region}/${weeks[k]}`,
}));

const asOf = "2026-11-13T22:00:00Z";
const fetched = asOf;
const files: Record<string, unknown> = {
  manifest: {
    subject: "Storefront monorepo", as_of: asOf, weeks,
    note: "Fictional 26-week history for calibration. The last four weeks match the weekly demo.",
    provenance: Object.fromEntries(["regions", "churn", "tests", "coverage", "incidents", "dependencies", "outcomes"].map((s) => [s, { source: `${s} (demo)`, fetched_at: fetched }])),
  },
  regions: regionsFile,
  churn: { weeks, regions: churn },
  tests: { weeks, regions: tests },
  coverage: { weeks, regions: coverage },
  incidents: { incidents: load("incidents").incidents },
  dependencies: { regions: deps },
  outcomes: { note: "Fictional. Each event is tagged with every condition whose came-true rule it meets.", events },
  proposals: {
    proposer: "AI proposer (Claude), reading the training weeks only",
    proposals: [
      { id: 1, rule: "heatRatio", from: 2, to: 2.5, why: "Most heat warnings were busy weeks that passed quietly. Every one that came true was 3x a usual week or more." },
      { id: 2, rule: "fogBelow", from: 0.5, to: 0.4, why: "Payments has sat in fog for months. A warning that never lifts stops being heard; a lower line would save it for the worst regions." },
      { id: 3, rule: "freezeDays", from: 90, to: 75, why: "Every thawed region that broke had been frozen 75 days or more." },
      { id: 4, rule: "fogBelow", from: 0.5, to: 0.55, why: "Most of the bugs fog missed came out of regions sitting just above the line, at 52% to 57% coverage." },
    ],
  },
};

mkdirSync(OUT, { recursive: true });
for (const [name, data] of Object.entries(files)) writeFileSync(join(OUT, `${name}.json`), JSON.stringify(data, null, 2) + "\n");
console.log(`Wrote ${N} weeks of history and ${events.length} outcome events to ${OUT}`);

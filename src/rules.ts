// The weather rules. Every condition comes from a fixed rule over the evidence, and
// a rule that needs a missing source simply cannot fire: no guessing.
// Codebase Weather Report, created by Jessica Mosley | LinkedIn: https://www.linkedin.com/in/jessmosley/ | GitHub: https://github.com/j-m-o/

import { SEVERITY, type Condition, type Sources } from "./types.ts";

/** The version of the rules below. A promotion from calibration writes a rules file with the next version. */
export const RULES_VERSION = "1.0";

export const RULES = {
  /** Snow: no commits for this many days before the end of the week. */
  freezeDays: 90,
  /** Fog: line coverage below this ratio. */
  fogBelow: 0.5,
  /** Windy: at least this many outdated dependencies. */
  windAt: 3,
  /** Heat wave: at least this many commits in the week... */
  heatMin: 15,
  /** ...and at least this multiple of the region's usual week. */
  heatRatio: 2,
};

/** The tunable weather rules: the defaults above, or a rules file a human promoted from calibration. */
export type Rules = { -readonly [K in keyof typeof RULES]: number };
export interface RulesFile { version: string; rules: Rules; promoted?: Record<string, unknown> }

const DAY = 86_400_000;
const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

export function weekBounds(weekStart: string): [number, number] {
  const a = Date.parse(weekStart);
  return [a, a + 7 * DAY];
}

/** The usual week for a region: the mean of the other weeks in the window. */
export function baseline(weekly: number[], k: number): number {
  const others = weekly.filter((_, i) => i !== k);
  return others.length ? others.reduce((s, x) => s + x, 0) / others.length : 0;
}

export interface Fired { condition: Condition; reason: string }

/** Every condition that fires for one region in week k, worst first. */
export function conditionsFor(id: string, k: number, weeks: string[], src: Sources, latest: boolean, asOf?: number, rules: Rules = RULES): Fired[] {
  const R = rules;
  const fired: Fired[] = [];
  const [ws, we] = weekBounds(weeks[k]!);
  // The latest week is read as of the report date, not its last day.
  const ref = latest && asOf !== undefined ? Math.min(we, asOf) : we;

  const open = (src.incidents?.incidents ?? []).filter((i) => i.region === id && Date.parse(i.opened_at) < we
    && (i.resolved_at == null || Date.parse(i.resolved_at) >= ws));
  if (open.length) fired.push({ condition: "storm", reason: `${open.map((i) => i.id).join(", ")} open` });

  const t = src.tests?.regions[id];
  if (t && (t.failing[k] ?? 0) > 0) fired.push({ condition: "rain", reason: `${plural(t.failing[k]!, "failing test")}` });

  const c = src.churn?.regions[id];
  if (c) {
    const n = c.weekly[k] ?? 0;
    const base = baseline(c.weekly, k);
    if (n >= R.heatMin && n >= R.heatRatio * Math.max(base, 1)) {
      fired.push({ condition: "heat", reason: `${plural(n, "commit")} against a usual ${Math.round(base)}` });
    }
  }

  const cov = src.coverage?.regions[id];
  if (cov && cov[k] !== undefined && cov[k]! < R.fogBelow) fired.push({ condition: "fog", reason: `line coverage ${Math.round(cov[k]! * 100)}%` });

  if (c) {
    const last = c.last_commit_at ? Date.parse(c.last_commit_at) : null;
    if (last === null) fired.push({ condition: "snow", reason: "no commits on record" });
    else if (last <= ref && (ref - last) / DAY >= R.freezeDays) {
      fired.push({ condition: "snow", reason: `no commits in ${Math.floor((ref - last) / DAY)} days` });
    }
  }

  // Dependencies are a snapshot of today, so wind only blows in the latest week.
  const d = src.dependencies?.regions[id];
  if (latest && d && d.outdated >= R.windAt) fired.push({ condition: "wind", reason: `${plural(d.outdated, "outdated dependency", "outdated dependencies")}` });

  if (t && (t.flaky[k] ?? 0) > 0) fired.push({ condition: "partly", reason: `${plural(t.flaky[k]!, "flaky test")}` });

  return fired.sort((a, b) => SEVERITY[b.condition] - SEVERITY[a.condition]);
}

/**
 * The direction over the window, and for how many weeks it has held: counted from the
 * first week that moved, so three fair weeks and one storm is "worsening for 1 week".
 */
export function trend(severities: number[]): { direction: "worsening" | "improving" | "steady"; weeks: number } {
  const n = severities.length;
  const run = (worse: boolean) => {
    let start = n - 1;
    while (start > 0 && (worse ? severities[start]! >= severities[start - 1]! : severities[start]! <= severities[start - 1]!)) start--;
    let first = start + 1;
    while (first < n && severities[first] === severities[start]) first++;
    return first < n ? n - first : 0;
  };
  const up = run(true);
  if (up && severities[n - 1]! > severities[n - 1 - up]!) return { direction: "worsening", weeks: up };
  const down = run(false);
  if (down && severities[n - 1]! < severities[n - 1 - down]!) return { direction: "improving", weeks: down };
  return { direction: "steady", weeks: 0 };
}

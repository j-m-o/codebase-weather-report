// Calibration: did the weather come true? Replays the forecast over past weeks, checks each
// warning against the trouble that followed, and judges proposed rule changes with the same
// guards as AI Assurance Loop. The AI may propose. The rules decide. Only a human promotes.
// Codebase Weather Report, created by Jessica Mosley | LinkedIn: https://www.linkedin.com/in/jessmosley/ | GitHub: https://github.com/j-m-o/

import { createHash } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { RULES, RULES_VERSION, conditionsFor, type Rules, type RulesFile } from "./rules.ts";
import type { Sources } from "./types.ts";

const DAY = 86_400_000;

/** The conditions that look ahead. Storm and rain report what is happening, so they are not graded. */
export const GRADED = ["heat", "fog", "snow", "wind"] as const;
export type Graded = (typeof GRADED)[number];

export const SETTINGS = {
  /** A warning came true if its trouble arrived during its week or within this many days after. */
  windowDays: 28,
  /** The most recent settled weeks, hidden from proposers and opened only by the rules. */
  holdoutWeeks: 4,
  /** Below this many settled region-weeks, a condition is still learning. */
  minGraded: 8,
  /** Below this many weeks with any reading, a condition is still learning. */
  minWeeks: 8,
  noisyBelow: 0.5,
  quietAbove: 0.25,
  maxProposals: 5,
  /** The weekly report reads a 4-week window; each past week is replayed the same way. */
  lookback: 4,
};

/** Guardians may never be tuned to miss more. */
export const GUARDIANS: readonly Graded[] = ["fog"];
/** Only these are charged for trouble they did not warn about. Incidents have many causes; a quiet heat gauge is not a miss. */
export const COUNTS_MISSES: readonly Graded[] = ["fog"];

export const RULE_CONDITION: Record<keyof Rules, Graded> = {
  heatMin: "heat", heatRatio: "heat", fogBelow: "fog", freezeDays: "snow", windAt: "wind",
};

export const CAME_TRUE_WHEN: Record<Graded, string> = {
  heat: "An incident opens in that region",
  fog: "A bug escapes in that region: an incident, or tests failing that were not failing before",
  snow: "The region breaks when someone finally changes it",
  wind: "A dependency-related incident or failure in that region",
};

export interface OutcomeEvent { id: string; region: string; at: string; conditions: Graded[]; summary?: string; ref: string }
export interface OutcomesFile { events: OutcomeEvent[] }

export type Outcome = "hit" | "false_alarm" | "miss" | "unwarned" | "calm" | "no_reading" | "pending";
export interface Row { region: string; week: string; k: number; warn: boolean | null; outcome: Outcome; events: string[] }
export interface Counts { hit: number; false_alarm: number; miss: number; unwarned: number; calm: number; no_reading: number; pending: number; correct: number; wrong: number }
export type Verdict = "trusted" | "noisy" | "quiet" | "learning";

export class CalibrationError extends Error {}

// ---------------------------------------------------------------- replay

/** The sources as the weekly report would have seen them in week k: a 4-week window ending at k. */
function windowAt(src: Sources, weeks: string[], k: number): { weeks: string[]; src: Sources } {
  const a = Math.max(0, k - SETTINGS.lookback + 1);
  const w = weeks.slice(a, k + 1);
  const out: Sources = {};
  if (src.churn) {
    out.churn = {
      weeks: w,
      regions: Object.fromEntries(Object.entries(src.churn.regions).map(([id, r]) => [id, {
        weekly: r.weekly.slice(a, k + 1),
        last_commit_at: r.last_commit_by_week ? (r.last_commit_by_week[k] ?? null) : r.last_commit_at,
      }])),
    };
  }
  if (src.coverage) out.coverage = { weeks: w, regions: Object.fromEntries(Object.entries(src.coverage.regions).map(([id, v]) => [id, v.slice(a, k + 1)])) };
  return { weeks: w, src: out };
}

/** Whether a condition warns for a region in week k under these rules; null when there is no reading. */
export function warns(cond: Graded, src: Sources, weeks: string[], k: number, id: string, rules: Rules): boolean | null {
  if (cond === "wind") {
    const v = src.dependencies?.regions[id]?.weekly?.[k];
    return v === undefined || v === null ? null : v >= rules.windAt;
  }
  if (cond === "heat" && (!src.churn?.regions[id] || k < 1)) return null;
  if (cond === "fog" && src.coverage?.regions[id]?.[k] === undefined) return null;
  if (cond === "snow") {
    const by = src.churn?.regions[id]?.last_commit_by_week;
    if (!by || typeof by[k] !== "string") return null;
  }
  const win = windowAt(src, weeks, k);
  return conditionsFor(id, win.weeks.length - 1, win.weeks, win.src, false, undefined, rules).some((f) => f.condition === cond);
}

/** Grade one condition for every region and week. Returns the rows and what became of each event. */
export function grade(cond: Graded, src: Sources, regions: string[], weeks: string[], events: OutcomeEvent[], rules: Rules, gradedAt: number) {
  const W = SETTINGS.windowDays * DAY;
  const rows: Row[] = [];
  const status: Record<string, "foreseen" | "missed" | "unwarned" | "unseen" | "before"> = {};
  for (const id of regions) {
    const mine = weeks.map((week, k) => {
      const ws = Date.parse(week);
      return { region: id, week, k, ws, we: ws + 7 * DAY, warn: warns(cond, src, weeks, k, id, rules), events: [] as string[], outcome: null as Outcome | null };
    });
    const trouble = events.filter((e) => e.region === id && e.conditions.includes(cond) && Date.parse(e.at) <= gradedAt)
      .sort((a, b) => a.at.localeCompare(b.at));
    for (const e of trouble) {
      const at = Date.parse(e.at);
      const seers = mine.filter((r) => r.warn && r.ws < at && at <= r.we + W);
      seers.forEach((r) => r.events.push(e.id));
      if (seers.length) { status[e.id] = "foreseen"; continue; }
      const watch = mine.filter((r) => r.ws < at).at(-1);
      if (!watch || at > watch.we + W) { status[e.id] = "before"; continue; }
      if (watch.warn === null) { status[e.id] = "unseen"; continue; }
      const charged = COUNTS_MISSES.includes(cond) ? "miss" : "unwarned";
      status[e.id] = charged === "miss" ? "missed" : "unwarned";
      watch.events.push(e.id);
      watch.outcome = charged;
    }
    for (const r of mine) {
      const settled = r.we + W <= gradedAt;
      let outcome: Outcome;
      if (r.warn === null) outcome = "no_reading";
      else if (r.warn) outcome = r.events.length ? "hit" : settled ? "false_alarm" : "pending";
      else outcome = r.outcome ?? (settled ? "calm" : "pending");
      rows.push({ region: r.region, week: r.week, k: r.k, warn: r.warn, outcome, events: r.events });
    }
  }
  return { rows, status };
}

export function tally(rows: Row[], only?: Set<number>): Counts {
  const c: Counts = { hit: 0, false_alarm: 0, miss: 0, unwarned: 0, calm: 0, no_reading: 0, pending: 0, correct: 0, wrong: 0 };
  for (const r of rows) if (!only || only.has(r.k)) c[r.outcome]++;
  c.correct = c.hit + c.calm;
  c.wrong = c.false_alarm + c.miss;
  return c;
}

export function verdict(cond: Graded, c: Counts, weeksWithData: number): Verdict {
  if (weeksWithData < SETTINGS.minWeeks || c.correct + c.wrong < SETTINGS.minGraded) return "learning";
  if (COUNTS_MISSES.includes(cond) && c.hit + c.miss && c.miss / (c.hit + c.miss) > SETTINGS.quietAbove) return "quiet";
  if (c.hit + c.false_alarm && c.hit / (c.hit + c.false_alarm) < SETTINGS.noisyBelow) return "noisy";
  return "trusted";
}

/** The most recent settled weeks, by index. */
export function holdout(weeks: string[], gradedAt: number): Set<number> {
  const settled = weeks.map((w, k) => [w, k] as const).filter(([w]) => Date.parse(w) + 7 * DAY + SETTINGS.windowDays * DAY <= gradedAt).map(([, k]) => k);
  return new Set(settled.slice(-SETTINGS.holdoutWeeks));
}

// ---------------------------------------------------------------- the scorecard

export interface History { sources: Sources; outcomes: OutcomesFile }

export interface ConditionCard {
  condition: Graded; counts: Counts; verdict: Verdict; guardian: boolean; countsMisses: boolean;
  weeksWithData: number; cameTrueWhen: string; setting: string;
  regions: Record<string, { hit: number; warned: number }>;
  unseen: string[];
}

export interface Scorecard {
  subject: string; gradedAt: string; rulesVersion: string; rules: Rules;
  weeks: string[]; settledWeeks: number; holdout: string[]; windowDays: number;
  totals: Counts; conditions: ConditionCard[];
  events: Record<string, { region: string; at: string; summary: string; ref: string }>;
  review: { status: "pending_human_review"; note: string };
}

export function settingText(cond: Graded, r: Rules): string {
  switch (cond) {
    case "heat": return `${r.heatMin}+ commits and ${r.heatRatio}x a usual week`;
    case "fog": return `Line coverage below ${Math.round(r.fogBelow * 100)}%`;
    case "snow": return `No commits for ${r.freezeDays} days`;
    case "wind": return `${r.windAt}+ outdated dependencies`;
  }
}

function context(h: History, asOf?: string) {
  const src = h.sources;
  if (!src.regions) throw new CalibrationError("regions.json is required");
  const weeks = src.manifest?.weeks ?? src.churn?.weeks ?? src.coverage?.weeks ?? [];
  if (!weeks.length) throw new CalibrationError("no weeks of history to replay");
  const problems = checkOutcomes(h.outcomes);
  if (problems.length) throw new CalibrationError(`outcomes.json fails the data contract: ${problems.join("; ")}`);
  const at = asOf ?? src.manifest?.as_of;
  const gradedAt = at ? Date.parse(at) : Date.now();
  return { src, weeks, regions: src.regions.regions.map((r) => r.id), events: h.outcomes.events, gradedAt, hold: holdout(weeks, gradedAt) };
}

export function checkOutcomes(o: unknown): string[] {
  const p: string[] = [];
  if (typeof o !== "object" || o === null || !Array.isArray((o as OutcomesFile).events)) return ["'events' must be a list"];
  (o as OutcomesFile).events.forEach((e, i) => {
    if (p.length >= 3) return;
    if (!e || typeof e.id !== "string") p.push(`events[${i}] needs an id`);
    else if (typeof e.region !== "string") p.push(`${e.id} needs a region`);
    else if (typeof e.at !== "string" || Number.isNaN(Date.parse(e.at))) p.push(`${e.id}: 'at' is not an ISO time`);
    else if (!Array.isArray(e.conditions) || !e.conditions.every((c) => (GRADED as readonly string[]).includes(c))) p.push(`${e.id}: conditions must be heat, fog, snow or wind`);
    else if (typeof e.ref !== "string" || !e.ref) p.push(`${e.id} needs a ref to its source record`);
  });
  return p;
}

export function scorecard(h: History, rulesFile: RulesFile = { version: RULES_VERSION, rules: { ...RULES } }, asOf?: string): Scorecard {
  const { src, weeks, regions, events, gradedAt, hold } = context(h, asOf);
  const rules = rulesFile.rules;
  const conditions = GRADED.map((cond): ConditionCard => {
    const { rows, status } = grade(cond, src, regions, weeks, events, rules, gradedAt);
    const counts = tally(rows);
    const weeksWithData = new Set(rows.filter((r) => r.warn !== null).map((r) => r.k)).size;
    const byRegion: ConditionCard["regions"] = {};
    for (const r of rows) {
      if (!r.warn || r.outcome === "pending") continue;
      const t = (byRegion[r.region] ??= { hit: 0, warned: 0 });
      t.warned++;
      if (r.outcome === "hit") t.hit++;
    }
    return {
      condition: cond, counts, verdict: verdict(cond, counts, weeksWithData), guardian: GUARDIANS.includes(cond),
      countsMisses: COUNTS_MISSES.includes(cond), weeksWithData, cameTrueWhen: CAME_TRUE_WHEN[cond], setting: settingText(cond, rules),
      regions: byRegion, unseen: Object.keys(status).filter((k) => status[k] === "unseen").sort(),
    };
  });
  const totals = tally([]);
  for (const c of conditions) for (const k of Object.keys(totals) as (keyof Counts)[]) totals[k] += c.counts[k];
  return {
    subject: src.manifest?.subject ?? "codebase", gradedAt: new Date(gradedAt).toISOString(), rulesVersion: rulesFile.version, rules,
    weeks, settledWeeks: weeks.filter((w) => Date.parse(w) + 7 * DAY + SETTINGS.windowDays * DAY <= gradedAt).length,
    holdout: [...hold].sort((a, b) => a - b).map((k) => weeks[k]!), windowDays: SETTINGS.windowDays, totals, conditions,
    events: Object.fromEntries(events.map((e) => [e.id, { region: e.region, at: e.at, summary: e.summary ?? "", ref: e.ref }])),
    review: { status: "pending_human_review", note: "Advisory. A human reviews the calibration before it is shared or acted on." },
  };
}

/** Track records per region, for the weekly report and for WREL to read on air. */
export type TrackRecords = Record<string, Partial<Record<Graded, { hit: number; warned: number }>>>;
export function trackRecords(card: Scorecard): TrackRecords {
  const out: TrackRecords = {};
  for (const c of card.conditions) {
    if (c.verdict === "learning") continue;
    for (const [region, t] of Object.entries(c.regions)) (out[region] ??= {})[c.condition] = t;
  }
  return out;
}

/** What a proposer may see: everything graded on training weeks only. The holdout weeks are left out entirely. */
export function trainView(h: History, rulesFile: RulesFile = { version: RULES_VERSION, rules: { ...RULES } }, asOf?: string) {
  const { src, weeks, regions, events, gradedAt, hold } = context(h, asOf);
  const train = new Set(weeks.map((_, k) => k).filter((k) => !hold.has(k)));
  return {
    subject: src.manifest?.subject ?? "codebase", rulesVersion: rulesFile.version, rules: rulesFile.rules,
    holdout: `${hold.size} weeks withheld`,
    conditions: GRADED.map((cond) => {
      const { rows } = grade(cond, src, regions, weeks, events, rulesFile.rules, gradedAt);
      const seen = rows.filter((r) => train.has(r.k) && r.outcome !== "pending");
      return { condition: cond, cameTrueWhen: CAME_TRUE_WHEN[cond], counts: tally(seen), weeks: seen.filter((r) => r.outcome !== "calm" && r.outcome !== "no_reading") };
    }),
  };
}

// ---------------------------------------------------------------- retuning

export interface Proposal { id?: number; rule: string; from: number; to: number; why: string }
export interface Failed { guard: "budget" | "invalid" | "guardian" | "holdout" | "regression" | "no_gain"; detail: string }
export interface Result {
  id: number; rule: string; condition: Graded | null; from: number; to: number; why: string;
  decision: "passed" | "rejected"; failed: Failed[];
  before?: { train: Counts; holdout: Counts; all: Counts }; after?: { train: Counts; holdout: Counts; all: Counts };
  trainWeeks?: number; holdoutWeeks?: number; regionCount?: number;
}
export interface Run { rulesVersion: string; gradedAt: string; proposer: string; status: "AWAITING_HUMAN_PROMOTION" | "NOTHING_TO_PROMOTE"; rule: string; results: Result[] }

const ORDER: Failed["guard"][] = ["budget", "invalid", "guardian", "holdout", "regression", "no_gain"];
const CORRECT = new Set<Outcome>(["hit", "calm"]);

/** "Escaped bug: ..." reads as "escaped bug: ..." mid-sentence; "INC-06: ..." stays as it is. */
function midSentence(text: string): string {
  return /^[A-Z][a-z]/.test(text) ? text[0]!.toLowerCase() + text.slice(1) : text;
}

function month(at: string) {
  const d = new Date(at);
  return `${d.toLocaleString("en-US", { month: "long", timeZone: "UTC" })} ${d.getUTCDate()}`;
}

export function judge(proposals: { proposer?: string; proposals: Proposal[] }, h: History,
  rulesFile: RulesFile = { version: RULES_VERSION, rules: { ...RULES } }, asOf?: string): Run {
  const { src, weeks, regions, events, gradedAt, hold } = context(h, asOf);
  const train = new Set(weeks.map((_, k) => k).filter((k) => !hold.has(k)));
  const ev = Object.fromEntries(events.map((e) => [e.id, e]));
  const results = proposals.proposals.map((p, i): Result => {
    const base: Result = { id: p.id ?? i + 1, rule: p.rule, condition: RULE_CONDITION[p.rule as keyof Rules] ?? null,
      from: p.from, to: p.to, why: p.why ?? "", decision: "rejected", failed: [] };
    if (i >= SETTINGS.maxProposals) return { ...base, failed: [{ guard: "budget", detail: `Only ${SETTINGS.maxProposals} proposals are judged per run` }] };
    const problems: string[] = [];
    if (!(p.rule in RULES)) problems.push(`${p.rule} is not a weather rule`);
    if (typeof p.to !== "number" || !Number.isFinite(p.to) || p.to < 0) problems.push("the new value must be a number of zero or more");
    if (p.rule === "fogBelow" && p.to > 1) problems.push("fogBelow is a share of lines, from 0 to 1");
    if (p.rule in RULES && p.from !== rulesFile.rules[p.rule as keyof Rules]) problems.push(`proposal is stale: ${p.rule} is ${rulesFile.rules[p.rule as keyof Rules]}, not ${p.from}`);
    if (p.from === p.to) problems.push("nothing changes");
    if (!p.why || !p.why.trim()) problems.push("every proposal must say why");
    if (problems.length) return { ...base, failed: [{ guard: "invalid", detail: problems.join("; ") }] };
    const cond = base.condition!;
    const next = { ...rulesFile.rules, [p.rule]: p.to } as Rules;
    const b = grade(cond, src, regions, weeks, events, rulesFile.rules, gradedAt);
    const a = grade(cond, src, regions, weeks, events, next, gradedAt);
    const before = { train: tally(b.rows, train), holdout: tally(b.rows, hold), all: tally(b.rows) };
    const after = { train: tally(a.rows, train), holdout: tally(a.rows, hold), all: tally(a.rows) };
    const failed: Failed[] = [];
    if (GUARDIANS.includes(cond) && after.all.miss > before.all.miss) {
      const first = Object.keys(a.status).filter((k) => a.status[k] === "missed" && b.status[k] !== "missed").map((k) => ev[k]!)
        .sort((x, y) => x.at.localeCompare(y.at))[0];
      failed.push({ guard: "guardian", detail: `A guardian condition may never miss more to look tidier${first
        ? `: it would have stayed silent before ${midSentence(first.summary || first.id)} in ${first.region} on ${month(first.at)}` : ""}` });
    }
    if (after.holdout.correct < before.holdout.correct) {
      failed.push({ guard: "holdout", detail: `The hidden weeks fell from ${before.holdout.correct} right to ${after.holdout.correct}: it fits the past, not the future` });
    }
    const broke = b.rows.filter((r, j) => train.has(r.k) && CORRECT.has(r.outcome) && !CORRECT.has(a.rows[j]!.outcome) && a.rows[j]!.outcome !== "pending");
    if (broke.length) failed.push({ guard: "regression", detail: `${broke.length} region-week${broke.length === 1 ? "" : "s"} read right before ${broke.length === 1 ? "is" : "are"} read wrong now` });
    if (after.train.correct <= before.train.correct) failed.push({ guard: "no_gain", detail: "No region-week is read better" });
    failed.sort((x, y) => ORDER.indexOf(x.guard) - ORDER.indexOf(y.guard));
    return { ...base, before, after, failed, decision: failed.length ? "rejected" : "passed",
      trainWeeks: train.size - weeks.filter((_, k) => train.has(k) && Date.parse(weeks[k]!) + 7 * DAY + SETTINGS.windowDays * DAY > gradedAt).length,
      holdoutWeeks: hold.size, regionCount: regions.length };
  });
  const passed = results.some((r) => r.decision === "passed");
  return {
    rulesVersion: rulesFile.version, gradedAt: new Date(gradedAt).toISOString(), proposer: proposals.proposer ?? "unnamed",
    status: passed ? "AWAITING_HUMAN_PROMOTION" : "NOTHING_TO_PROMOTE",
    rule: "The AI may propose. The rules decide. Only a human promotes.", results,
  };
}

/** A plain, deterministic proposer. It sees training weeks only, so it can be fooled like any other. */
export const CANDIDATES: Record<keyof Rules, number[]> = {
  heatMin: [10, 12, 15, 20, 25, 30], heatRatio: [1.5, 2, 2.5, 3, 3.5, 4], fogBelow: [0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7],
  freezeDays: [30, 45, 60, 90, 120, 180], windAt: [1, 2, 3, 4, 5, 6, 8],
};
export function suggest(h: History, rulesFile: RulesFile = { version: RULES_VERSION, rules: { ...RULES } }, asOf?: string) {
  const { src, weeks, regions, events, gradedAt, hold } = context(h, asOf);
  const train = new Set(weeks.map((_, k) => k).filter((k) => !hold.has(k)));
  const out: Proposal[] = [];
  for (const rule of Object.keys(RULES) as (keyof Rules)[]) {
    const cond = RULE_CONDITION[rule];
    const b = grade(cond, src, regions, weeks, events, rulesFile.rules, gradedAt);
    const base = tally(b.rows, train);
    let best: { v: number; c: number } | null = null;
    for (const v of CANDIDATES[rule]) {
      if (v === rulesFile.rules[rule]) continue;
      const a = grade(cond, src, regions, weeks, events, { ...rulesFile.rules, [rule]: v }, gradedAt);
      const c = tally(a.rows, train).correct;
      const broke = b.rows.some((r, j) => train.has(r.k) && CORRECT.has(r.outcome) && !CORRECT.has(a.rows[j]!.outcome) && a.rows[j]!.outcome !== "pending");
      if (!broke && c >= base.correct + 2 && (!best || c > best.c)) best = { v, c };
    }
    if (best) out.push({ id: out.length + 1, rule, from: rulesFile.rules[rule], to: best.v,
      why: `On the weeks I can see, ${cond} reads ${best.c} region-weeks right instead of ${base.correct}.` });
  }
  return { proposer: "calibrate suggest (training weeks only)", proposals: out };
}

// ---------------------------------------------------------------- ledger and promotion

function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v);
}
const hashOf = (e: Record<string, unknown>) => createHash("sha256").update(stable(Object.fromEntries(Object.entries(e).filter(([k]) => k !== "hash")))).digest("hex");

export type Entry = Record<string, unknown> & { seq: number; kind: string; prev: string | null; hash: string };
export function readLedger(path: string): Entry[] {
  return existsSync(path) ? readFileSync(path, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as Entry) : [];
}
/** Append-only and hash-chained: each line carries the hash of the line before, so an edit shows. */
export function append(path: string, entry: Record<string, unknown>): Entry {
  const rows = readLedger(path);
  const e = { seq: rows.length + 1, ...entry, prev: rows.at(-1)?.hash ?? null } as Entry;
  e.hash = hashOf(e);
  appendFileSync(path, stable(e) + "\n");
  return e;
}
export function verifyLedger(path: string): string[] {
  const p: string[] = [];
  let prev: string | null = null;
  readLedger(path).forEach((e, i) => {
    if (e.seq !== i + 1) p.push(`line ${i + 1}: sequence is ${e.seq}`);
    if (e.prev !== prev) p.push(`line ${i + 1}: chain broken`);
    if (hashOf(e) !== e.hash) p.push(`line ${i + 1}: contents changed after writing`);
    prev = e.hash;
  });
  return p;
}

export function logRun(path: string, run: Run, card: Scorecard): Entry {
  if (!readLedger(path).length) {
    const t = card.totals;
    append(path, { kind: "baseline", at: run.gradedAt, rulesVersion: run.rulesVersion, cameTrue: t.hit, warned: t.hit + t.false_alarm,
      note: "The rules as they stand. Nothing changes without a human promotion." });
  }
  const runs = readLedger(path).filter((e) => e.kind === "run").length;
  return append(path, { kind: "run", run: runs + 1, at: run.gradedAt, rulesVersion: run.rulesVersion, proposer: run.proposer, status: run.status,
    results: run.results.map((r) => ({ id: r.id, rule: r.rule, from: r.from, to: r.to, why: r.why, decision: r.decision,
      failed: r.failed.map((f) => f.guard), reasons: r.failed.map((f) => f.detail) })) });
}

export function bump(version: string): string {
  const [major = "1", minor = "0"] = version.split(".");
  return `${major}.${Number(minor) + 1}`;
}

/** A human promotes passed proposals from the latest run into a new rules file. */
export function promote(path: string, ids: number[], by: string, current: RulesFile, at: string): RulesFile {
  if (!by || !by.trim()) throw new CalibrationError("A promotion must say who approved it (--by)");
  const problems = verifyLedger(path);
  if (problems.length) throw new CalibrationError(`The ledger does not verify: ${problems.join("; ")}`);
  const run = readLedger(path).filter((e) => e.kind === "run").at(-1) as (Entry & { run: number; rulesVersion: string; results: { id: number; rule: string; from: number; to: number; decision: string }[] }) | undefined;
  if (!run) throw new CalibrationError("No judged run to promote from");
  if (run.rulesVersion !== current.version) throw new CalibrationError(`The latest run judged rules ${run.rulesVersion}, but these rules are ${current.version}`);
  const rules = { ...current.rules };
  const seen = new Set<string>();
  const changes = ids.map((id) => {
    const r = run.results.find((x) => x.id === id);
    if (!r) throw new CalibrationError(`Proposal ${id} is not in run ${run.run}`);
    if (r.decision !== "passed") throw new CalibrationError(`Proposal ${id} was rejected by the rules and cannot be promoted`);
    if (seen.has(r.rule)) throw new CalibrationError(`Two proposals change ${r.rule}; promote one`);
    seen.add(r.rule);
    if (rules[r.rule as keyof Rules] !== r.from) throw new CalibrationError(`${r.rule} is no longer ${r.from}`);
    rules[r.rule as keyof Rules] = r.to;
    return { id, rule: r.rule, from: r.from, to: r.to };
  });
  const version = bump(current.version);
  const entry = append(path, { kind: "promotion", at, run: run.run, by: by.trim(), fromVersion: current.version, toVersion: version, changes });
  return { version, rules, promoted: { fromVersion: current.version, run: run.run, ids, by: by.trim(), at, ledgerEntry: entry.seq, ledgerHash: entry.hash } };
}

export function loadRules(path?: string): RulesFile {
  if (!path) return { version: RULES_VERSION, rules: { ...RULES } };
  const f = JSON.parse(readFileSync(path, "utf8")) as RulesFile;
  for (const k of Object.keys(RULES) as (keyof Rules)[]) {
    if (typeof f.rules?.[k] !== "number") throw new CalibrationError(`${path}: rules.${k} must be a number`);
  }
  return f;
}

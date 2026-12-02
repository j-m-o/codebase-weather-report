// Builds the weather report from the sources: one forecast per region, the featured
// region, the counts and the evidence behind every reading.
// Codebase Weather Report, created by Jessica Mosley | LinkedIn: https://www.linkedin.com/in/jessmosley/ | GitHub: https://github.com/j-m-o/

import { CONDITION_NAME, LEVEL, SEVERITY, SOURCES, type Condition, type Readings, type RegionReport, type Report, type SourceName, type Sources } from "./types.ts";
import { RULES, RULES_VERSION, baseline, conditionsFor, trend, type RulesFile } from "./rules.ts";

const DAY = 86_400_000;
const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
const WEEKLY: SourceName[] = ["churn", "tests", "coverage"];

function headline(c: Condition, r: Readings, reasons: string[]): string {
  const name = CONDITION_NAME[c];
  switch (c) {
    case "storm": {
      const fails = r.failing ? `, and ${plural(r.failing, "test is", "tests are")} failing this week` : "";
      if (r.openIncidents.length) {
        return `Thunderstorms. ${r.openIncidents.join(" and ")} ${r.openIncidents.length === 1 ? "is" : "are"} open${fails}.`;
      }
      return `Thunderstorms. ${r.weekIncidents.join(" and ")} hit this week and has since cleared${fails}.`;
    }
    case "rain": return `Rain. ${plural(r.failing ?? 0, "test is", "tests are")} failing this week.`;
    case "heat": return `Heat wave. ${plural(r.commits ?? 0, "commit")} this week, against a usual ${Math.round(r.commitsBaseline ?? 0)}.`;
    case "fog": return `Fog. Line coverage is ${r.visibility}%.`;
    case "snow": return r.daysSinceCommit === null ? "Snow. No commits on record." : `Snow. No commits in ${r.daysSinceCommit} days.`;
    case "wind": return `Windy. ${plural(r.wind ?? 0, "outdated dependency", "outdated dependencies")}.`;
    case "partly": return `Partly cloudy. ${plural(r.flaky ?? 0, "flaky test")} this week.`;
    case "sunny": {
      const parts = [];
      if (r.failing !== null) parts.push("no failing or flaky tests");
      if (r.visibility !== null) parts.push(`coverage ${r.visibility}%`);
      return parts.length ? `${name}. ${parts.join(", ").replace(/^./, (m) => m.toUpperCase())}.` : `${name}, as far as the instruments can tell.`;
    }
  }
  return `${name}. ${reasons.join("; ")}.`;
}

export interface ReportOptions {
  /** Rules a human promoted from calibration. Default: the built-in rules. */
  rules?: RulesFile;
  /** Track records from calibration, per region and condition. */
  track?: Record<string, RegionReport["track"]>;
}

export function buildReport(sources: Sources, problems: Record<string, string[]> = {}, asOfArg?: string, opts: ReportOptions = {}): Report {
  const R = opts.rules?.rules ?? RULES;
  if (!sources.regions) {
    throw new Error("regions.json is required: it says which paths make up each region of the map");
  }
  const src: Sources = { ...sources };
  const probs: Record<string, string[]> = { ...problems };
  const weeks = src.manifest?.weeks ?? src.churn?.weeks ?? src.tests?.weeks ?? src.coverage?.weeks ?? [];
  // A weekly source on a different calendar is set aside rather than misread.
  for (const name of WEEKLY) {
    const s = src[name] as { weeks: string[] } | undefined;
    if (s && s.weeks.join() !== weeks.join()) {
      probs[name] = [`its weeks (${s.weeks.join(", ")}) do not match the report's (${weeks.join(", ")})`];
      delete src[name];
    }
  }
  if (!weeks.length) throw new Error("no weeks to report on: give manifest.weeks or a weekly source");
  const asOf = asOfArg ?? src.manifest?.as_of ?? new Date(Date.parse(weeks.at(-1)!) + 7 * DAY - 1).toISOString();
  const k = weeks.length - 1;
  const missing = SOURCES.filter((s) => s !== "regions" && !src[s]);

  const regionList = sources.regions.regions;
  const regions: RegionReport[] = regionList.map(({ id, paths }) => {
    const fired = conditionsFor(id, k, weeks, src, true, Date.parse(asOf), R);
    const condition: Condition = fired[0]?.condition ?? "sunny";
    const c = src.churn?.regions[id];
    const t = src.tests?.regions[id];
    const cov = src.coverage?.regions[id];
    const dep = src.dependencies?.regions[id];
    const asOfMs = Date.parse(asOf);
    const weekStart = Date.parse(weeks[k]!), weekEnd = weekStart + 7 * DAY;
    const readings: Readings = {
      commits: c ? (c.weekly[k] ?? 0) : null,
      commitsBaseline: c ? baseline(c.weekly, k) : null,
      temperature: c ? Math.min(140, 32 + (c.weekly[k] ?? 0)) : null,
      failing: t ? (t.failing[k] ?? 0) : null,
      flaky: t ? (t.flaky[k] ?? 0) : null,
      testFiles: t ? t.test_files : null,
      humidity: t ? (t.test_files ? Math.round((100 * (t.flaky[k] ?? 0)) / t.test_files) : 0) : null,
      visibility: cov && cov[k] !== undefined ? Math.round(cov[k]! * 100) : null,
      wind: dep ? dep.outdated : null,
      daysSinceCommit: c && c.last_commit_at ? Math.floor((asOfMs - Date.parse(c.last_commit_at)) / DAY) : null,
      openIncidents: (src.incidents?.incidents ?? [])
        .filter((i) => i.region === id && Date.parse(i.opened_at) <= asOfMs && (i.resolved_at == null || Date.parse(i.resolved_at) > asOfMs))
        .map((i) => i.id),
      weekIncidents: (src.incidents?.incidents ?? [])
        .filter((i) => i.region === id && Date.parse(i.opened_at) < weekEnd && (i.resolved_at == null || Date.parse(i.resolved_at) >= weekStart))
        .map((i) => i.id),
    };
    const history = weeks.map((w, i) => {
      const f = conditionsFor(id, i, weeks, src, i === k, Date.parse(asOf), R);
      return { week: w, condition: f[0]?.condition ?? ("sunny" as Condition), reasons: f.map((x) => x.reason) };
    });
    // The trend leaves out snapshot-only readings (dependencies), which have no history to compare.
    const tr = trend(weeks.map((_, i) => SEVERITY[conditionsFor(id, i, weeks, src, false, undefined, R)[0]?.condition ?? "sunny"]));
    const trendText = tr.direction === "steady" ? "Steady over the last four weeks."
      : `${tr.direction === "worsening" ? "Worsening" : "Improving"} for ${plural(tr.weeks, "week")}.`;
    const noReading: SourceName[] = [];
    if (!c) noReading.push("churn");
    if (!t) noReading.push("tests");
    if (!cov) noReading.push("coverage");
    if (!dep) noReading.push("dependencies");
    if (!src.incidents) noReading.push("incidents");
    const reasons = fired.map((f) => f.reason);
    return {
      id, paths, condition, level: LEVEL[condition], reasons, readings, noReading, history,
      headline: headline(condition, readings, reasons),
      trend: { ...tr, text: trendText },
      ...(opts.track?.[id] && Object.keys(opts.track[id]!).length ? { track: opts.track[id] } : {}),
    };
  });

  const featured = [...regions].sort((a, b) => SEVERITY[b.condition] - SEVERITY[a.condition]
    || (b.readings.temperature ?? 0) - (a.readings.temperature ?? 0) || a.id.localeCompare(b.id))[0]!.id;
  const count = (l: string) => regions.filter((r) => r.level === l).length;
  return {
    subject: src.manifest?.subject ?? "your codebase",
    asOf, weeks, regions, featured,
    counts: { warnings: count("warning"), advisories: count("advisory"), fair: count("fair") },
    missing, problems: probs, provenance: src.manifest?.provenance ?? {},
    review: { status: "pending_human_review", note: "Every reading comes from a fixed rule over the evidence listed with it." },
    rulesVersion: opts.rules?.version ?? RULES_VERSION,
  };
}

/** Regions a change touches, by longest matching path prefix. */
export function regionsForPaths(report: Report, files: string[]): RegionReport[] {
  const hit = new Set<string>();
  for (const f of files) {
    let best: { id: string; len: number } | null = null;
    for (const r of report.regions) {
      for (const p of r.paths) {
        const pre = p.replace(/\/+$/, "");
        if ((f === pre || f.startsWith(`${pre}/`)) && (!best || pre.length > best.len)) best = { id: r.id, len: pre.length };
      }
    }
    if (best) hit.add(best.id);
  }
  return report.regions.filter((r) => hit.has(r.id));
}
